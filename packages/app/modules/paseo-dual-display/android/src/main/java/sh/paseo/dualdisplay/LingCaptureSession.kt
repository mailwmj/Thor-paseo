package sh.paseo.dualdisplay

import java.io.File
import java.util.Locale

/** Abstract 16 kHz mono PCM stream so capture lifecycle and tail logic are testable without Android. */
internal interface PcmSource {
  companion object {
    /** Sentinel returned by synthetic test sources when no more samples remain. */
    const val EOF = Int.MIN_VALUE
  }

  /**
   * Reads up to `buffer.size` PCM samples.
   * Returns sample count (>0), 0 when no frame was ready yet, [EOF] on clean end, or <0 on error.
   */
  fun read(buffer: ShortArray): Int

  /** Halts capture immediately; invoked on cancel, error, or after post-release tail completes. */
  fun stopImmediate()
}

/** Coordinates release tail duration (`~400 ms` on normal stop, `0 ms` on short-press cancel). */
internal class ReleaseTailController(
  private val tailMs: Long = DEFAULT_POST_RELEASE_TAIL_MS,
  private val nowMs: () -> Long,
) {
  companion object {
    const val DEFAULT_POST_RELEASE_TAIL_MS = 400L
  }

  private val lock = Any()
  @Volatile private var stopRequested = false
  @Volatile private var cancelled = false
  @Volatile private var failed = false
  private var stopDeadlineMs = Long.MAX_VALUE

  val isStopRequested: Boolean get() = stopRequested
  val isCancelled: Boolean get() = cancelled
  val isFailed: Boolean get() = failed
  val shouldFlush: Boolean get() = !cancelled && !failed

  fun requestStop(): Boolean {
    synchronized(lock) {
      if (cancelled || failed || stopRequested) return false
      stopRequested = true
      stopDeadlineMs = nowMs() + maxOf(0L, tailMs)
      return true
    }
  }

  fun requestCancel(): Boolean {
    synchronized(lock) {
      if (cancelled) return false
      cancelled = true
      stopRequested = true
      stopDeadlineMs = Long.MIN_VALUE
      return true
    }
  }

  fun markFailed(): Boolean {
    synchronized(lock) {
      if (failed || cancelled) return false
      failed = true
      stopRequested = true
      stopDeadlineMs = Long.MIN_VALUE
      return true
    }
  }

  fun shouldContinueReading(): Boolean = synchronized(lock) {
    if (cancelled || failed) return false
    if (!stopRequested) return true
    nowMs() < stopDeadlineMs
  }
}

/** Selects at most Ling's single-clip maximum duration from session audio when fallback triggers. */
internal object LingSessionFallback {
  const val MAX_CLIP_SECONDS = 30
  const val MAX_CLIP_SAMPLES = MAX_CLIP_SECONDS * Segmenter.RATE
  const val MAX_RETAINED_SAMPLES = 120 * Segmenter.RATE

  fun selectBestSlice(samples: ShortArray, maxSamples: Int = MAX_CLIP_SAMPLES): ShortArray {
    if (maxSamples <= 0 || samples.isEmpty()) return ShortArray(0)
    if (samples.size <= maxSamples) return samples
    val blockSize = minOf(Segmenter.FRAME, maxSamples)
    val numBlocks = samples.size / blockSize
    val windowBlocks = maxOf(1, maxSamples / blockSize)
    if (numBlocks <= windowBlocks) {
      return samples.copyOfRange(samples.size - maxSamples, samples.size)
    }

    val energies = DoubleArray(numBlocks)
    for (b in 0 until numBlocks) {
      val start = b * blockSize
      var sumSq = 0.0
      for (i in start until start + blockSize) {
        val norm = samples[i].toDouble() / 32768.0
        sumSq += norm * norm
      }
      energies[b] = sumSq / blockSize
    }
    val sorted = energies.sortedArray()
    val floorEnergy = sorted[(0.20 * (sorted.size - 1)).toInt()]
    val prefix = DoubleArray(numBlocks + 1)
    for (b in 0 until numBlocks) {
      prefix[b + 1] = prefix[b] + maxOf(0.0, energies[b] - floorEnergy)
    }

    val lastStartBlock = numBlocks - windowBlocks
    val trailingEnergy = prefix[numBlocks] - prefix[lastStartBlock]
    var bestStartBlock = lastStartBlock
    var bestEnergy = -1.0
    for (startBlock in 0..lastStartBlock) {
      val windowEnergy = prefix[startBlock + windowBlocks] - prefix[startBlock]
      if (windowEnergy > bestEnergy) {
        bestEnergy = windowEnergy
        bestStartBlock = startBlock
      }
    }
    if (trailingEnergy >= bestEnergy) {
      bestStartBlock = lastStartBlock
    }
    val startSample = if (bestStartBlock == lastStartBlock) {
      samples.size - maxSamples
    } else {
      bestStartBlock * blockSize
    }
    return samples.copyOfRange(startSample, startSample + maxSamples)
  }
}

/** Bounded session audio retainer cleared immediately once normal segmentation produces a clip. */
internal class FallbackAudioBuffer(
  private val maxRetainedSamples: Int = LingSessionFallback.MAX_RETAINED_SAMPLES,
) {
  private val chunks = ArrayDeque<ShortArray>()
  var totalSamples: Int = 0
    private set

  fun append(samples: ShortArray) {
    if (samples.isEmpty()) return
    val copy = samples.copyOf()
    chunks.addLast(copy)
    totalSamples += copy.size
    while (totalSamples > maxRetainedSamples && chunks.isNotEmpty()) {
      val head = chunks.first()
      val overflow = totalSamples - maxRetainedSamples
      if (head.size <= overflow) {
        chunks.removeFirst()
        totalSamples -= head.size
      } else {
        chunks.removeFirst()
        chunks.addFirst(head.copyOfRange(overflow, head.size))
        totalSamples -= overflow
      }
    }
  }

  fun clear() {
    chunks.clear()
    totalSamples = 0
  }

  fun isNotEmpty(): Boolean = totalSamples > 0

  fun toShortArray(): ShortArray {
    if (totalSamples == 0) return ShortArray(0)
    val out = ShortArray(totalSamples)
    var offset = 0
    for (chunk in chunks) {
      System.arraycopy(chunk, 0, out, offset, chunk.size)
      offset += chunk.size
    }
    return out
  }

  fun buildSegment(
    segmentIndex: Int = 1,
    maxSamples: Int = LingSessionFallback.MAX_CLIP_SAMPLES,
  ): Segment? {
    if (totalSamples == 0) return null
    val selected = LingSessionFallback.selectBestSlice(toShortArray(), maxSamples)
    return if (selected.isEmpty()) null else Segment(segmentIndex, 0.0, selected)
  }
}

internal data class CaptureOutcome(
  val stats: SegmenterStats,
  val gainStats: DigitalGainStats,
  val usedFallback: Boolean,
)

/** Session-scoped diagnostic switches read once from Android system properties at session start. */
internal data class LingSessionFlags(
  val gainEnabled: Boolean = true,
  val legacySeg: Boolean = false,
)

/** Reads runtime diagnostic flags (`debug.paseo.ling.*`) with pure-JVM defaults when offline. */
internal object LingDebugFlags {
  const val GAIN_PROP_KEY = "debug.paseo.ling.gain"
  const val LEGACY_SEG_PROP_KEY = "debug.paseo.ling.legacyseg"

  fun readSessionFlags(reader: (String) -> String? = ::readSystemProperty): LingSessionFlags {
    val gainRaw = reader(GAIN_PROP_KEY)?.trim()?.lowercase(Locale.US)
    val legacyRaw = reader(LEGACY_SEG_PROP_KEY)?.trim()?.lowercase(Locale.US)
    val gainEnabled = gainRaw != "0" && gainRaw != "false"
    val legacySeg = legacyRaw == "1" || legacyRaw == "true"
    return LingSessionFlags(gainEnabled = gainEnabled, legacySeg = legacySeg)
  }

  internal fun readSystemProperty(key: String): String? = try {
    val cls = Class.forName("android.os.SystemProperties")
    val method = cls.getMethod("get", String::class.java, String::class.java)
    method.invoke(null, key, "") as? String
  } catch (_: Throwable) {
    null
  }
}

/**
 * Debug-only audio dump helper gated by `adb shell setprop debug.paseo.ling.dump 1` (off by
 * default) for inspecting TTS reproduction clips via `adb pull`. Writes both the encoded clip and
 * its matching `.pcm.wav` pre-encode WAV, retaining at most [MAX_FILES] newest dump entries.
 */
internal object LingDebugAudioDump {
  const val PROP_KEY = "debug.paseo.ling.dump"
  const val DIR_NAME = "ling-dump"
  const val PCM_WAV_SUFFIX = ".pcm.wav"
  const val MAX_FILES = 3
  private val writeLock = Any()
  private var sequence = 0L

  fun isEnabled(reader: (String) -> String? = LingDebugFlags::readSystemProperty): Boolean {
    val value = reader(PROP_KEY)?.trim()?.lowercase(Locale.US) ?: return false
    return value == "1" || value == "true"
  }

  fun extensionForMimeType(mimeType: String): String = when (mimeType) {
    "audio/aac" -> "aac"
    else -> "wav"
  }

  fun writeAndPrune(
    dumpDir: File,
    mimeType: String,
    bytes: ByteArray,
    sessionId: Long,
    segmentIndex: Int,
    pcmWavBytes: ByteArray? = null,
    nowMs: Long = System.currentTimeMillis(),
    maxFiles: Int = MAX_FILES,
  ): File? {
    if (maxFiles <= 0 || bytes.isEmpty()) return null
    return synchronized(writeLock) {
      if (!dumpDir.exists() && !dumpDir.mkdirs()) return@synchronized null
      sequence += 1L
      val stem = String.format(
        Locale.US,
        "ling-%013d-%06d-s%d-seg%d",
        nowMs.coerceAtLeast(0L),
        sequence,
        sessionId,
        segmentIndex,
      )
      val target = File(dumpDir, "$stem.${extensionForMimeType(mimeType)}")
      target.writeBytes(bytes)
      if (pcmWavBytes != null && pcmWavBytes.isNotEmpty()) {
        File(dumpDir, "$stem$PCM_WAV_SUFFIX").writeBytes(pcmWavBytes)
      }
      pruneOldest(dumpDir, maxFiles)
      target
    }
  }

  private fun dumpGroupKey(name: String): String = when {
    name.endsWith(PCM_WAV_SUFFIX) -> name.removeSuffix(PCM_WAV_SUFFIX)
    else -> {
      val dot = name.lastIndexOf('.')
      if (dot > 0) name.substring(0, dot) else name
    }
  }

  private fun pruneOldest(dumpDir: File, maxEntries: Int) {
    val files = dumpDir.listFiles()?.filter { it.isFile } ?: return
    val groups = files.groupBy { dumpGroupKey(it.name) }
    if (groups.size <= maxEntries) return
    val ordered = groups.entries.sortedWith(
      compareBy<Map.Entry<String, List<File>>>(
        { entry -> entry.value.minOf { it.lastModified() } },
        { entry -> entry.key },
      ),
    )
    val toDelete = ordered.size - maxEntries
    for (i in 0 until toDelete) {
      for (file in ordered[i].value) {
        file.delete()
      }
    }
  }
}

/**
 * Runs one capture session's PCM -> [DigitalGainProcessor] -> [Segmenter] -> [FallbackAudioBuffer]
 * pipeline and enforces clean cancellation vs post-release tail flush.
 */
internal object LingCaptureRunner {
  fun run(
    source: PcmSource,
    tail: ReleaseTailController,
    gain: DigitalGainProcessor = DigitalGainProcessor(),
    gainEnabled: Boolean = true,
    segmenter: Segmenter = Segmenter(),
    fallback: FallbackAudioBuffer = FallbackAudioBuffer(),
    onFirstFrame: (samples: Int) -> Unit = {},
    onReadError: (errorCode: Int) -> Unit = {},
    onFallbackTriggered: (SegmenterStats) -> Unit = {},
    onSegment: (Segment) -> Unit,
  ): CaptureOutcome {
    var normalEmitted = false
    segmenter.onSegment = { segment ->
      normalEmitted = true
      fallback.clear()
      onSegment(segment)
    }

    val buffer = ShortArray(Segmenter.FRAME)
    var seenFirstFrame = false
    while (tail.shouldContinueReading()) {
      val count = source.read(buffer)
      if (tail.isCancelled || tail.isFailed) break
      when {
        count == PcmSource.EOF -> break
        count > 0 -> {
          if (!seenFirstFrame) {
            seenFirstFrame = true
            onFirstFrame(count)
          }
          val rawSlice = if (count == buffer.size) buffer.copyOf() else buffer.copyOf(count)
          val processed = if (gainEnabled) gain.process(rawSlice) else rawSlice
          if (!normalEmitted) {
            fallback.append(processed)
          }
          segmenter.feed(processed)
        }
        count == 0 -> {
          // Transient 0-sample read on Android: keep looping while `tail.shouldContinueReading()`.
        }
        else -> {
          onReadError(count)
          break
        }
      }
    }

    source.stopImmediate()
    segmenter.onRms = null
    if (tail.shouldFlush) {
      segmenter.flush()
    }

    val stats = segmenter.stats()
    var usedFallback = false
    if (tail.shouldFlush && stats.emittedSegments == 0 && stats.discardedSegments > 0) {
      val fallbackSegment = fallback.buildSegment(segmentIndex = 1)
      if (fallbackSegment != null) {
        usedFallback = true
        onFallbackTriggered(stats)
        onSegment(fallbackSegment)
      }
    }
    fallback.clear()
    return CaptureOutcome(
      stats = stats,
      gainStats = gain.stats(),
      usedFallback = usedFallback,
    )
  }
}
