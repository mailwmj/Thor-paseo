// Adapted from wquguru/cicada (f119ba6), Apache-2.0; https://github.com/wquguru/cicada
package sh.paseo.dualdisplay

/// A stretch of speech to send to Ming: where it starts (seconds since listening began) and its
/// 16 kHz mono samples.
class Segment(val index: Int, val start: Double, val samples: ShortArray) {
    val seconds get() = samples.size / Segmenter.RATE.toDouble()
}

internal data class SegmenterStats(
    val noiseFloorDbfs: Double?,
    val thresholdDbfs: Double,
    val speechMedianDbfs: Double?,
    val speechP90Dbfs: Double?,
    val discardedSegments: Int,
    val emittedSegments: Int,
    val tailRule4Used: Boolean = false,
)

/** Diagnostic snapshot emitted whenever [Segmenter] discards a candidate segment. */
internal data class SegmentDiscardInfo(
    val reason: String,
    val fromFlush: Boolean,
    val durationMs: Long,
    val loudMs: Long,
    val topRatio: Double,
    val dipRatio: Double,
    val aboveRatio: Double,
    val noiseFloorDbfs: Double?,
    val thresholdDbfs: Double,
)

/// Cuts the audio into stretches of speech by loudness alone: a pause of 0.6 s ends one, and one
/// that runs to 2.5 s is cut at its quietest moment in the last 0.8 s. Shorter segments let dictation
/// display text during long utterances; word-boundary quality still depends on the recording.
/// Not thread-safe: fed from the listening worker only.
class Segmenter(private val legacyMode: Boolean = false) {
    companion object {
        const val RATE = 16000
        internal const val FRAME = 480 // 30 ms
        private const val STEP = 160 // 10 ms: a key click is judged in these, as the Mac's VoiceActivity does
        private const val ONSET = 3 // steps of sound before it counts as speech
        internal const val NOISE_MARGIN_DB = 6.0
        internal const val MIN_THRESHOLD_DB = -60.0
        internal const val INITIAL_THRESHOLD_DB = -54.0
        private const val LEGACY_STEADY = 2.0
        private const val LEGACY_DIPS = 2.5
        private const val MAX_TRACKED_NOISE_FRAMES = 250
        private const val STEADY_BOOTSTRAP_FRAMES = 15
        private const val STEADY_BOOTSTRAP_SPREAD_DB = 5.0
        @Volatile var threshold = 0.003
        @Volatile var pause = 0.6
        @Volatile var maxLength = 2.5
        @Volatile var minSpeech = 0.25
        @Volatile var minFlushSpeech = 0.1
        @Volatile var minWord = 0.2 // a word on its own (isWord): this much over gate / 4
        @Volatile var steady = 1.40 // frames' 90th / 10th percentile below this: not speech…
        @Volatile var dips = 1.75 // …unless the median is this far over the 10th, quiet ones held at gate / 8
        @Volatile var short = 2.0 // a sound up to this long, with real quiet (gate / 4) on both sides…
        @Volatile var swell = Math.pow(10.0, 10 / 20.0) // …that swells and fades by 10 dB is a word: see isWord
        @Volatile var fade = Math.pow(10.0, 30 / 20.0) // its rise and fade reach this far under its loudest step (or gate / 4 if lower)
        @Volatile var voiced = 0.15 // a word's full frames crossing zero under this often (per sample) have voice in them: see isVoiced
        // Expand initial/segment pre-roll to ~300 ms so fast press-to-speak preserves soft word onsets.
        internal const val PRE_ROLL = 0.30
        private const val TAIL = 0.15
        private const val CUT_WINDOW = 0.8
        @Volatile var above = 0.25 // under this share of its loud frames' energy over 100 Hz: rumble, not speech
        // A first-order high-pass at 100 Hz, for how much of a sound is above it (isRumble).
        private val HIGH_PASS = 1.0 / (1.0 + 2.0 * Math.PI * 100.0 / RATE)
    }

    private val pending = ShortList()            // samples not yet a whole frame
    private val current = ShortList()            // the open segment
    private val levels = ArrayList<Double>()     // per frame of `current`
    private val highs = ArrayList<Double>()      // per frame of `current`: its level over 100 Hz
    private val speech = ArrayList<Boolean>()    // per frame of `current`: whether it held speech (isSpeech)
    private var sounding = 0                     // 10 ms steps of sound in a row so far
    private var carried = false                  // the sound that made the last frame speech began in the frame before
    private var hx = 0.0                         // the high-pass's last input and output, carried from frame to frame
    private var hy = 0.0
    private val before = ArrayDeque<Triple<ShortArray, Double, Double>>() // recent quiet frames and their levels, for the pre-roll
    private val idle = ArrayDeque<Double>()      // levels of the last 0.6 s of quiet frames
    private var lead: Double? = null             // the quietest of those when the open segment began
    private var consumed = 0L                    // samples seen, for timestamps
    private var currentStart = 0.0
    private var quietFrames = 0
    private var loudFrames = 0
    private var index = 0
    private var discardedSegments = 0
    private var tailRule4Used = false
    private val quietFrameDbs = ArrayList<Double>()
    private val speechFrameDbs = ArrayList<Double>()
    private val idleNoiseDbs = ArrayDeque<Double>()
    private val idleNoiseHighs = ArrayDeque<Double>()
    private var trackedNoiseFloorDbfs: Double? = null
    private var currentThresholdDbfs = if (legacyMode) Wav.rmsToDb(threshold) else INITIAL_THRESHOLD_DB
    private var currentThresholdRms = if (legacyMode) threshold else dbToRms(INITIAL_THRESHOLD_DB)
    private var currentNoiseRms = 0.0
    private var currentNoiseHighRms = 0.0

    var onSegment: ((Segment) -> Unit)? = null
    var onRms: ((Double) -> Unit)? = null
    internal var onSegmentDiscarded: ((SegmentDiscardInfo) -> Unit)? = null

    fun feed(samples: ShortArray) {
        pending.addAll(samples, 0, samples.size)
        val whole = pending.size / FRAME * FRAME
        var i = 0
        while (i < whole) { step(pending.slice(i, i + FRAME)); i += FRAME }
        pending.removeFirst(whole)
    }

    /// Ends the open segment (listening stopped).
    fun flush() {
        if (current.size > 0) {
            close(current.size - quietFrames * FRAME + (TAIL * RATE).toInt(), fromFlush = !legacyMode)
        }
    }

    /// Whether the frame holds speech: sound that has lasted 30 ms, judged in 10 ms steps against the
    /// active adaptive threshold, so a lone key click neither opens a segment nor breaks a pause.
    private fun isSpeech(frame: ShortArray): Boolean {
        val line = if (legacyMode) threshold else currentThresholdRms
        var said = false
        var early = sounding > 0
        var i = 0
        while (i < frame.size) {
            val end = minOf(frame.size, i + STEP)
            var sum = 0.0
            for (k in i until end) sum += frame[k].toDouble() * frame[k]
            if (Math.sqrt(sum / (end - i)) / 32768 >= line) {
                if (++sounding >= ONSET && !said) { said = true; carried = early }
            } else { sounding = 0; early = false }
            i = end
        }
        return said
    }

    internal fun stats(): SegmenterStats {
        val noiseFloor = if (legacyMode) {
            percentile(quietFrameDbs, 0.50) ?: percentile(speechFrameDbs, 0.10)
        } else {
            trackedNoiseFloorDbfs ?: percentile(quietFrameDbs, 0.50) ?: percentile(speechFrameDbs, 0.10)
        }
        return SegmenterStats(
            noiseFloorDbfs = noiseFloor,
            thresholdDbfs = if (legacyMode) Wav.rmsToDb(threshold) else currentThresholdDbfs,
            speechMedianDbfs = percentile(speechFrameDbs, 0.50),
            speechP90Dbfs = percentile(speechFrameDbs, 0.90),
            discardedSegments = discardedSegments,
            emittedSegments = index,
            tailRule4Used = tailRule4Used,
        )
    }

    private fun percentile(values: List<Double>, ratio: Double): Double? {
        if (values.isEmpty()) return null
        val sorted = values.sorted()
        val idx = (ratio * (sorted.size - 1)).toInt().coerceIn(0, sorted.lastIndex)
        return sorted[idx]
    }

    private fun dbToRms(db: Double): Double = Math.pow(10.0, db / 20.0)

    private fun netRms(level: Double, floorRms: Double = currentNoiseRms): Double =
        if (floorRms <= 0.0) level else Math.sqrt(maxOf(0.0, level * level - floorRms * floorRms))

    private fun updateNoiseModel() {
        val trackedDb: Double? = when {
            idleNoiseDbs.isNotEmpty() -> percentile(idleNoiseDbs, 0.50)
            quietFrameDbs.isNotEmpty() -> percentile(quietFrameDbs, 0.25)
            speechFrameDbs.size >= STEADY_BOOTSTRAP_FRAMES -> {
                val p10 = percentile(speechFrameDbs, 0.10)!!
                val p90 = percentile(speechFrameDbs, 0.90)!!
                if (p90 - p10 < STEADY_BOOTSTRAP_SPREAD_DB) percentile(speechFrameDbs, 0.50) else null
            }
            else -> null
        }
        trackedNoiseFloorDbfs = trackedDb
        currentThresholdDbfs = if (trackedDb != null) {
            maxOf(MIN_THRESHOLD_DB, trackedDb + NOISE_MARGIN_DB)
        } else {
            INITIAL_THRESHOLD_DB
        }
        currentThresholdRms = dbToRms(currentThresholdDbfs)
        currentNoiseRms = if (trackedDb == null || trackedDb <= Wav.SILENCE_DB + 0.1) 0.0 else dbToRms(trackedDb)
        currentNoiseHighRms = if (trackedDb == null || trackedDb <= Wav.SILENCE_DB + 0.1 || idleNoiseHighs.isEmpty()) {
            0.0
        } else {
            percentile(idleNoiseHighs, 0.50) ?: 0.0
        }
    }

    private fun step(frame: ShortArray) {
        val level = Wav.rms(frame)
        val db = Wav.rmsToDb(level)
        onRms?.invoke(level)
        val high = high(frame)
        val loud = isSpeech(frame)
        var noiseSampleAdded = false
        if (loud) {
            speechFrameDbs.add(db)
        } else {
            quietFrameDbs.add(db)
            // Only true idle or settled pause (>= 120 ms quiet) feeds the ambient floor tracker so
            // brief consonant/syllable dips inside an active utterance never pull the gate upward.
            if (!legacyMode && (current.size == 0 || quietFrames >= 4)) {
                idleNoiseDbs.addLast(db)
                if (idleNoiseDbs.size > MAX_TRACKED_NOISE_FRAMES) idleNoiseDbs.removeFirst()
                idleNoiseHighs.addLast(high)
                if (idleNoiseHighs.size > MAX_TRACKED_NOISE_FRAMES) idleNoiseHighs.removeFirst()
                noiseSampleAdded = true
            }
        }
        if (!legacyMode && (noiseSampleAdded || (!loud && idleNoiseDbs.isEmpty()) ||
            (idleNoiseDbs.isEmpty() && quietFrameDbs.isEmpty() && speechFrameDbs.size >= STEADY_BOOTSTRAP_FRAMES))
        ) {
            updateNoiseModel()
        }
        val now = consumed / RATE.toDouble()
        consumed += frame.size

        if (current.size == 0) {
            if (!loud) {
                idle.addLast(level)
                while (idle.size > (pause * RATE / FRAME).toInt()) idle.removeFirst()
                before.addLast(Triple(frame, level, high))
                while (before.size > PRE_ROLL * RATE / FRAME + 1) before.removeFirst()
                return
            }
            // One frame more when the sound began in the last quiet one.
            while (before.size > PRE_ROLL * RATE / FRAME + (if (carried) 1 else 0)) before.removeFirst()
            currentStart = now - before.size * FRAME / RATE.toDouble()
            lead = idle.minOrNull()
            idle.clear()
            for ((f, l, h) in before) { current.addAll(f, 0, f.size); levels.add(l); highs.add(h); speech.add(false) }
            before.clear()
            quietFrames = 0; loudFrames = 0
        }

        current.addAll(frame, 0, frame.size)
        levels.add(level)
        highs.add(high)
        speech.add(loud)
        if (loud) { quietFrames = 0; loudFrames++ } else quietFrames++

        if (quietFrames * FRAME >= pause * RATE) {
            close(current.size - quietFrames * FRAME + (TAIL * RATE).toInt())
        } else if (current.size >= maxLength * RATE) {
            // The quietest frame in the last 2 s; the rest starts the next segment.
            val from = maxOf(1, levels.size - (CUT_WINDOW * RATE / FRAME).toInt())
            var cut = from
            for (i in from until levels.size) if (levels[i] < levels[cut]) cut = i
            close(cut * FRAME)
        }
    }

    private fun activeGateRms(): Double = if (legacyMode) threshold else currentThresholdRms

    private fun activeFloorRms(): Double = if (legacyMode) 0.0 else currentNoiseRms

    /// Steady sound just over the gate (a fan, hum, hiss) isn't speech: evaluated on excess
    /// amplitude above the tracked noise floor so quiet speech over room noise still clears `dips`.
    private fun steadyMetrics(frameLevels: List<Double>): Triple<Boolean, Double, Double> {
        val gate = activeGateRms()
        val floor = activeFloorRms()
        val netGate = if (legacyMode) gate else maxOf(1e-9, netRms(gate, floor))
        val steadyLimit = if (legacyMode) LEGACY_STEADY else steady
        val dipsLimit = if (legacyMode) LEGACY_DIPS else dips
        val first = frameLevels.indexOfFirst { it >= gate }
        val last = frameLevels.indexOfLast { it >= gate }
        if (first < 0 || last <= first) return Triple(false, 0.0, 0.0)
        val body = frameLevels.subList(first, last + 1)
        val top = body.map { maxOf(netRms(it, floor), netGate) }.sorted()
        val topRatio = top[(0.9 * (top.size - 1)).toInt()] / top[(0.1 * (top.size - 1)).toInt()]
        val low = body.map { maxOf(netRms(it, floor), netGate / 8) }.sorted()
        val dipRatio = low[(0.5 * (low.size - 1)).toInt()] / low[(0.1 * (low.size - 1)).toInt()]
        return Triple(topRatio < steadyLimit && dipRatio < dipsLimit, topRatio, dipRatio)
    }

    internal fun isSteady(frameLevels: List<Double>): Boolean = steadyMetrics(frameLevels).first

    /// A short word on its own: swells and fades by 10 dB over quiet background noise before and after.
    internal fun isWord(frameLevels: List<Double>): Boolean {
        val gate = activeGateRms()
        val floor = activeFloorRms()
        val netGate = if (legacyMode) gate else maxOf(1e-9, netRms(gate, floor))
        val first = frameLevels.indexOfFirst { it >= gate }
        val last = frameLevels.indexOfLast { it >= gate }
        if (first < 0 || (last - first + 1) * FRAME > short * RATE) return false
        val quietLimit = if (legacyMode) gate / 4 else maxOf(netGate / 2, floor * 0.75)
        val q = lead ?: return false
        if (last + 1 >= frameLevels.size) return false
        val tailMin = frameLevels.subList(last + 1, frameLevels.size).minOrNull()!!
        if (netRms(q, floor) > quietLimit || netRms(tailMin, floor) > quietLimit) return false
        val samples = current.slice(0, current.size)
        val steps = ArrayList<Double>()
        var i = 0
        while (i + STEP <= samples.size) {
            var sum = 0.0
            for (k in i until i + STEP) sum += samples[k].toDouble() * samples[k]
            steps.add(netRms(Math.sqrt(sum / STEP) / 32768, floor))
            i += STEP
        }
        if (steps.isEmpty()) return false
        val rise = if (legacyMode) {
            minOf(quietLimit, steps.max() / fade)
        } else {
            maxOf(floor * 0.75, minOf(netGate / 4, steps.max() / fade))
        }
        var from: Int
        var to: Int
        if (legacyMode) {
            from = steps.indexOfFirst { it >= rise }
            to = steps.indexOfLast { it >= rise }
            if (from < 0 || to < from) return false
        } else {
            val stepsPerFrame = FRAME / STEP
            from = minOf(first * stepsPerFrame, steps.lastIndex)
            to = minOf(last * stepsPerFrame + stepsPerFrame - 1, steps.lastIndex)
            while (from > 0 && steps[from - 1] >= rise) from--
            while (to + 1 < steps.size && steps[to + 1] >= rise) to++
            if (to < from) return false
        }
        val body = steps.subList(from, to + 1).map { maxOf(it, netGate / 8) }.sorted()
        val low = maxOf(2, (0.05 * (body.size - 1)).toInt())
        return low < body.size && body[(0.9 * (body.size - 1)).toInt()] >= swell * body[low] && isVoiced(frameLevels, samples)
    }

    /// Whether a word has voice in it: 2 or more of its full frames (within 3 dB of its 90th
    /// percentile) cross zero under `voiced` times a sample.
    private fun isVoiced(frameLevels: List<Double>, samples: ShortArray): Boolean {
        val full = frameLevels.sorted()[(0.9 * (frameLevels.size - 1)).toInt()] / Math.sqrt(2.0)
        var slow = 0
        for (i in frameLevels.indices) {
            if (frameLevels[i] < full) continue
            val start = i * FRAME
            val end = minOf(samples.size, start + FRAME)
            var crossings = 0
            for (k in start + 1 until end) if ((samples[k] >= 0) != (samples[k - 1] >= 0)) crossings++
            if (crossings < voiced * (end - start - 1)) slow++
        }
        return slow >= 2
    }

    /// The frame's level over 100 Hz (RMS after the high-pass), the filter running on across frames.
    private fun high(frame: ShortArray): Double {
        val a = HIGH_PASS
        var x0 = hx; var y = hy; var total = 0.0
        for (s in frame) {
            val x = s.toDouble()
            y = a * (y + x - x0)
            x0 = x
            total += y * y
        }
        hx = x0; hy = y
        return if (frame.isEmpty()) 0.0 else Math.sqrt(total / frame.size) / 32768
    }

    /// Rumble, not speech: under a quarter of excess energy above the noise floor is over 100 Hz.
    private fun rumbleMetrics(frameLevels: List<Double>, frameHighs: List<Double>): Pair<Boolean, Double> {
        val gate = activeGateRms()
        val floorSq = if (legacyMode) 0.0 else currentNoiseRms * currentNoiseRms
        val floorHighSq = if (legacyMode) 0.0 else currentNoiseHighRms * currentNoiseHighRms
        var full = 0.0; var above = 0.0
        for (i in 0 until minOf(frameLevels.size, frameHighs.size)) {
            if (frameLevels[i] < gate) continue
            full += maxOf(0.0, frameLevels[i] * frameLevels[i] - floorSq)
            above += maxOf(0.0, frameHighs[i] * frameHighs[i] - floorHighSq)
        }
        if (full <= 0.0) return false to 0.0
        val ratio = above / full
        return (above < Segmenter.above * full) to ratio
    }

    internal fun isRumble(frameLevels: List<Double>, frameHighs: List<Double>): Boolean =
        rumbleMetrics(frameLevels, frameHighs).first

    /// Emits `current[0 until end]` and keeps what follows as the start of the next segment.
    private fun close(endAt: Int, fromFlush: Boolean = false) {
        val end = endAt.coerceIn(0, current.size)
        val samples = current.slice(0, end)
        val rest = current.slice(end, current.size)
        val restLevels = ArrayList(levels.subList(minOf(levels.size, end / FRAME), levels.size))
        val restHighs = ArrayList(highs.subList(minOf(highs.size, end / FRAME), highs.size))
        val restSpeech = ArrayList(speech.subList(minOf(speech.size, end / FRAME), speech.size))
        val start = currentStart
        val gate = activeGateRms()
        val floor = activeFloorRms()
        val netGate = if (legacyMode) gate else netRms(gate, floor)
        val sent = ArrayList(levels.subList(0, minOf(levels.size, end / FRAME)))
        val sentSpeech = speech.subList(0, sent.size)
        val sentLoudCount = maxOf(sentSpeech.count { it }, sent.count { it >= gate })
        val durationMs = samples.size * 1000L / RATE
        val loudMs = (if (fromFlush) sentLoudCount else loudFrames) * FRAME * 1000L / RATE
        var discardReason = "unknown"
        var topRatio = 0.0
        var dipRatio = 0.0
        var aboveRatio = 0.0
        // On release flush, skip `isWord`, `minSpeech`, and `isSteady` so low-level/smooth final
        // words with >= 0.1 s above the active threshold are never discarded.
        val said = when {
            fromFlush -> (sentLoudCount * FRAME >= minFlushSpeech * RATE).also {
                if (!it) discardReason = "flush-too-short"
            }
            isWord(levels) -> (sent.count { netRms(it, floor) >= netGate / 4 } * FRAME >= minWord * RATE).also {
                if (!it) discardReason = "word-too-short"
            }
            loudFrames * FRAME < minSpeech * RATE -> {
                discardReason = "too-short"
                false
            }
            else -> {
                val (steadySound, tr, dr) = steadyMetrics(sent)
                topRatio = tr
                dipRatio = dr
                if (steadySound) {
                    discardReason = "steady"
                    false
                } else {
                    true
                }
            }
        }
        val heard = if (said) {
            val (rumbleSound, ar) = rumbleMetrics(sent, ArrayList(highs.subList(0, sent.size)))
            aboveRatio = ar
            if (rumbleSound) {
                discardReason = "rumble"
                false
            } else {
                true
            }
        } else {
            false
        }
        if (fromFlush && heard) tailRule4Used = true
        val noiseFloorSnapshot = if (legacyMode) {
            percentile(quietFrameDbs, 0.50) ?: percentile(speechFrameDbs, 0.10)
        } else {
            trackedNoiseFloorDbfs ?: percentile(quietFrameDbs, 0.50) ?: percentile(speechFrameDbs, 0.10)
        }
        val thresholdSnapshot = if (legacyMode) Wav.rmsToDb(threshold) else currentThresholdDbfs
        current.clear(); levels.clear(); highs.clear(); speech.clear()
        quietFrames = 0; loudFrames = 0
        if (heard) {
            // Increment index unconditionally; placing `++index` inside `onSegment?.invoke(...)`
            // short-circuits `emittedSegments` to 0 whenever no listener is attached.
            val segment = Segment(++index, Math.round(start * 1000) / 1000.0, samples)
            onSegment?.invoke(segment)
        } else {
            discardedSegments++
            onSegmentDiscarded?.invoke(
                SegmentDiscardInfo(
                    reason = discardReason,
                    fromFlush = fromFlush,
                    durationMs = durationMs,
                    loudMs = loudMs,
                    topRatio = topRatio,
                    dipRatio = dipRatio,
                    aboveRatio = aboveRatio,
                    noiseFloorDbfs = noiseFloorSnapshot,
                    thresholdDbfs = thresholdSnapshot,
                ),
            )
        }

        // A forced cut carries on with the remainder; after a pause the remainder is silence.
        if (restSpeech.any { it }) {
            currentStart = start + end / RATE.toDouble()
            lead = null
            current.addAll(rest, 0, rest.size)
            levels.addAll(restLevels)
            highs.addAll(restHighs)
            speech.addAll(restSpeech)
            var trailing = 0
            for (i in speech.indices.reversed()) { if (speech[i]) break; trailing++ }
            quietFrames = trailing
            loudFrames = speech.count { it }
        }
    }
}

/// A growable ShortArray (no boxing on the audio path).
internal class ShortList {
    private var a = ShortArray(RATE_HINT)
    var size = 0; private set

    fun addAll(src: ShortArray, from: Int, to: Int) {
        val n = to - from
        if (size + n > a.size) a = a.copyOf(maxOf(a.size * 2, size + n))
        System.arraycopy(src, from, a, size, n)
        size += n
    }

    fun slice(from: Int, to: Int): ShortArray = a.copyOfRange(from, to)

    fun removeFirst(n: Int) {
        System.arraycopy(a, n, a, 0, size - n)
        size -= n
    }

    fun clear() { size = 0 }

    private companion object { const val RATE_HINT = 16000 }
}
