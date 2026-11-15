package sh.paseo.dualdisplay

import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.pow
import kotlin.math.roundToInt

/** Snapshot of per-session adaptive digital gain and ambient floor estimation. */
internal data class DigitalGainState(
  val initialized: Boolean = false,
  val rawNoiseFloorDb: Double = Wav.SILENCE_DB,
  val hasSpeech: Boolean = false,
  val speechLevelDb: Double = LingDigitalGain.TARGET_SPEECH_DB,
  val makeupGainDb: Double = 0.0,
  val appliedGainDb: Double = 0.0,
  val maxAppliedGainDb: Double = 0.0,
)

/** Summary metrics emitted at session end for observability. */
internal data class DigitalGainStats(
  val effectiveGainDb: Double,
  val maxAppliedGainDb: Double,
)

/**
 * Pure-Kotlin speech-aware makeup gain with soft limiting.
 *
 * Smoothly estimates active speech RMS relative to the tracked ambient floor and lifts quiet speech
 * toward [TARGET_SPEECH_DB] (capped at [MAX_GAIN_DB]), while keeping pure silence/ambient noise at
 * unity gain and softly limiting peaks strictly below 0 dBFS.
 */
internal object LingDigitalGain {
  const val TARGET_SPEECH_DB = -26.0
  const val MAX_GAIN_DB = 24.0
  const val INITIAL_FLOOR_MAX_DB = -54.0
  const val MIN_SPEECH_ABS_DB = -63.0
  const val SPEECH_TRIGGER_SNR_DB = 6.0
  const val APPLY_SNR_FLOOR_DB = 3.0
  const val APPLY_SNR_FULL_DB = 6.0
  const val DIGITAL_SILENCE_THRESHOLD_DB = -80.0

  const val FLOOR_FALL_TAU_MS = 400.0
  const val FLOOR_BOOTSTRAP_TAU_MS = 150.0
  const val FLOOR_AMBIENT_RISE_TAU_MS = 2500.0
  const val FLOOR_SPEECH_RISE_TAU_MS = 18_000.0
  const val FLOOR_AMBIENT_BAND_DB = 10.0

  const val SPEECH_UP_TAU_MS = 120.0
  const val SPEECH_DOWN_TAU_MS = 2500.0
  const val GAIN_ATTACK_TAU_MS = 15.0
  const val GAIN_RELEASE_TAU_MS = 45.0
  const val GAIN_NOISE_RELEASE_TAU_MS = 12.0

  const val LIMITER_KNEE = 0.80
  const val LIMITER_CEILING = 0.999

  fun dbToLinear(db: Double): Double = 10.0.pow(db / 20.0)

  /** Softly compresses normalized amplitudes above [LIMITER_KNEE] so output stays below 0 dBFS. */
  fun softLimit(sample: Double): Double {
    if (sample.isNaN()) return 0.0
    val absX = abs(sample)
    if (absX <= LIMITER_KNEE) return sample
    if (absX.isInfinite()) return if (sample < 0.0) -LIMITER_CEILING else LIMITER_CEILING
    val excess = absX - LIMITER_KNEE
    val headroom = LIMITER_CEILING - LIMITER_KNEE
    val limited = LIMITER_KNEE + headroom * (excess / (excess + headroom))
    return if (sample < 0.0) -limited else limited
  }

  /** Advances the noise-floor, speech-level, and applied-gain estimates for one frame of [dtMs]. */
  fun stepEstimate(state: DigitalGainState, rawDb: Double, dtMs: Double): DigitalGainState {
    val db = if (rawDb.isFinite()) rawDb.coerceIn(Wav.SILENCE_DB, 0.0) else Wav.SILENCE_DB
    val elapsedMs = if (dtMs.isFinite() && dtMs > 0.0) dtMs else 0.0
    val isAboveSpeechMin = db >= MIN_SPEECH_ABS_DB

    // Anchor the floor on the first non-silent ambient frame rather than pre-warm digital zeros so
    // room noise (~-57..-68 dBFS) arriving after initial zero buffers is not misclassified as speech.
    val shouldSeedFloor = !state.initialized ||
      (state.rawNoiseFloorDb <= DIGITAL_SILENCE_THRESHOLD_DB && !state.hasSpeech && db > DIGITAL_SILENCE_THRESHOLD_DB)
    if (shouldSeedFloor) {
      val initFloor = minOf(db, INITIAL_FLOOR_MAX_DB)
      val snrDb = db - initFloor
      val isSpeech = isAboveSpeechMin && snrDb >= SPEECH_TRIGGER_SNR_DB
      val speechDb = if (isSpeech) db else TARGET_SPEECH_DB
      val makeup = if (isSpeech) (TARGET_SPEECH_DB - speechDb).coerceIn(0.0, MAX_GAIN_DB) else 0.0
      val targetApplied = if (isSpeech) makeup * snrFactor(snrDb) else 0.0
      val applied = approachExp(0.0, targetApplied, elapsedMs, GAIN_ATTACK_TAU_MS)
        .coerceIn(0.0, MAX_GAIN_DB)
      return DigitalGainState(
        initialized = true,
        rawNoiseFloorDb = initFloor,
        hasSpeech = isSpeech,
        speechLevelDb = speechDb,
        makeupGainDb = makeup,
        appliedGainDb = applied,
        maxAppliedGainDb = maxOf(state.maxAppliedGainDb, applied),
      )
    }

    val floorTau = when {
      db < state.rawNoiseFloorDb -> FLOOR_FALL_TAU_MS
      !isAboveSpeechMin && state.rawNoiseFloorDb <= DIGITAL_SILENCE_THRESHOLD_DB -> FLOOR_BOOTSTRAP_TAU_MS
      !isAboveSpeechMin || db - state.rawNoiseFloorDb <= FLOOR_AMBIENT_BAND_DB -> FLOOR_AMBIENT_RISE_TAU_MS
      else -> FLOOR_SPEECH_RISE_TAU_MS
    }
    val nextFloor = approachExp(state.rawNoiseFloorDb, db, elapsedMs, floorTau)
      .coerceIn(Wav.SILENCE_DB, 0.0)
    val snrDb = db - nextFloor
    val isSpeech = isAboveSpeechMin && snrDb >= SPEECH_TRIGGER_SNR_DB

    val nextHasSpeech: Boolean
    val nextSpeechDb: Double
    val nextMakeup: Double
    if (isSpeech) {
      nextHasSpeech = true
      nextSpeechDb = if (!state.hasSpeech) {
        db
      } else {
        val speechTau = if (db >= state.speechLevelDb) SPEECH_UP_TAU_MS else SPEECH_DOWN_TAU_MS
        approachExp(state.speechLevelDb, db, elapsedMs, speechTau)
      }
      nextMakeup = (TARGET_SPEECH_DB - nextSpeechDb).coerceIn(0.0, MAX_GAIN_DB)
    } else {
      nextHasSpeech = state.hasSpeech
      nextSpeechDb = state.speechLevelDb
      nextMakeup = state.makeupGainDb
    }

    val targetApplied = if (nextHasSpeech && db >= MIN_SPEECH_ABS_DB - 2.0) {
      nextMakeup * snrFactor(snrDb)
    } else {
      0.0
    }
    val gainTau = when {
      targetApplied >= state.appliedGainDb -> GAIN_ATTACK_TAU_MS
      targetApplied <= 0.0 -> GAIN_NOISE_RELEASE_TAU_MS
      else -> GAIN_RELEASE_TAU_MS
    }
    val nextApplied = approachExp(state.appliedGainDb, targetApplied, elapsedMs, gainTau)
      .coerceIn(0.0, MAX_GAIN_DB)

    return DigitalGainState(
      initialized = true,
      rawNoiseFloorDb = nextFloor,
      hasSpeech = nextHasSpeech,
      speechLevelDb = nextSpeechDb,
      makeupGainDb = nextMakeup,
      appliedGainDb = nextApplied,
      maxAppliedGainDb = maxOf(state.maxAppliedGainDb, nextApplied),
    )
  }

  /** Applies estimated makeup gain with per-sample linear ramp and soft limiting to one frame. */
  fun processFrame(
    state: DigitalGainState,
    frame: ShortArray,
    sampleRate: Int = Segmenter.RATE,
  ): Pair<DigitalGainState, ShortArray> {
    if (frame.isEmpty()) return state to frame
    val rawDb = Wav.rmsToDb(Wav.rms(frame))
    val dtMs = frame.size * 1000.0 / sampleRate
    val nextState = stepEstimate(state, rawDb, dtMs)

    val startGain = dbToLinear(state.appliedGainDb)
    val endGain = dbToLinear(nextState.appliedGainDb)
    if (state.appliedGainDb == 0.0 && nextState.appliedGainDb == 0.0 && isBelowLimiterKnee(frame)) {
      return nextState to frame.copyOf()
    }

    val out = ShortArray(frame.size)
    val denom = maxOf(1, frame.size - 1)
    for (i in frame.indices) {
      val gain = startGain + (endGain - startGain) * (i.toDouble() / denom)
      val scaled = (frame[i].toDouble() / 32768.0) * gain
      out[i] = (softLimit(scaled) * 32767.0).roundToInt().coerceIn(-32767, 32767).toShort()
    }
    return nextState to out
  }

  private fun snrFactor(snrDb: Double): Double =
    ((snrDb - APPLY_SNR_FLOOR_DB) / (APPLY_SNR_FULL_DB - APPLY_SNR_FLOOR_DB)).coerceIn(0.0, 1.0)

  private fun approachExp(current: Double, target: Double, dtMs: Double, tauMs: Double): Double {
    if (dtMs <= 0.0 || tauMs <= 0.0) return current
    val alpha = 1.0 - exp(-dtMs / tauMs)
    return current + alpha * (target - current)
  }

  private fun isBelowLimiterKnee(frame: ShortArray): Boolean {
    val kneeRaw = (LIMITER_KNEE * 32767.0).toInt()
    for (sample in frame) {
      val mag = abs(sample.toInt())
      if (mag > kneeRaw) return false
    }
    return true
  }
}

/** Stateful frame-by-frame wrapper used during one push-to-talk capture session. */
internal class DigitalGainProcessor(private val sampleRate: Int = Segmenter.RATE) {
  var state: DigitalGainState = DigitalGainState()
    private set

  fun process(samples: ShortArray): ShortArray {
    if (samples.isEmpty()) return samples
    if (samples.size <= Segmenter.FRAME) {
      val (next, out) = LingDigitalGain.processFrame(state, samples, sampleRate)
      state = next
      return out
    }
    val out = ShortArray(samples.size)
    var offset = 0
    while (offset < samples.size) {
      val end = minOf(samples.size, offset + Segmenter.FRAME)
      val slice = samples.copyOfRange(offset, end)
      val (next, processed) = LingDigitalGain.processFrame(state, slice, sampleRate)
      state = next
      System.arraycopy(processed, 0, out, offset, processed.size)
      offset = end
    }
    return out
  }

  fun stats(): DigitalGainStats = DigitalGainStats(
    effectiveGainDb = if (state.hasSpeech) state.makeupGainDb else 0.0,
    maxAppliedGainDb = state.maxAppliedGainDb,
  )
}
