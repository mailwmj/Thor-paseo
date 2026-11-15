package sh.paseo.dualdisplay

import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.log10
import kotlin.math.sqrt

/** Encoded audio ready to send to Ling, together with its MIME type. */
internal data class Clip(
  val bytes: ByteArray,
  val mimeType: String,
)

/** Small PCM helpers shared by the segmenter and Ling's WAV fallback. */
internal object Wav {
  const val MIN_LEVEL_DB = -55.0
  const val MAX_LEVEL_DB = -10.0
  const val SILENCE_DB = -96.0
  const val LEVEL_INTERVAL_MS = 66L

  /** Root-mean-square amplitude, normalized to full-scale signed 16-bit PCM. */
  fun rms(samples: ShortArray): Double {
    if (samples.isEmpty()) return 0.0
    var energy = 0.0
    for (sample in samples) {
      val normalized = sample.toDouble() / 32768.0
      energy += normalized * normalized
    }
    return sqrt(energy / samples.size)
  }

  /** Converts normalized PCM RMS into unclipped dBFS (`[-96.0, 0.0]`) for adaptive UI and logs. */
  fun rmsToDb(rms: Double): Double {
    if (rms.isNaN() || rms <= 0.0) return SILENCE_DB
    return (20.0 * log10(rms)).coerceIn(SILENCE_DB, 0.0)
  }

  /** Maps normalized PCM RMS into `[0.0, 1.0]` on a dB scale (`-55 dBFS`..`-10 dBFS`). */
  fun rmsToLevel(rms: Double): Double {
    if (rms.isNaN() || rms <= 0.0) return 0.0
    val db = 20.0 * log10(rms)
    return ((db - MIN_LEVEL_DB) / (MAX_LEVEL_DB - MIN_LEVEL_DB)).coerceIn(0.0, 1.0)
  }

  /** Encodes mono signed 16-bit PCM as a canonical 44-byte-header RIFF/WAVE file. */
  fun bytes(samples: ShortArray, sampleRate: Int = Segmenter.RATE): ByteArray {
    require(sampleRate > 0) { "sampleRate must be positive" }
    val dataSize = Math.multiplyExact(samples.size, 2)
    val buffer = ByteBuffer.allocate(Math.addExact(44, dataSize)).order(ByteOrder.LITTLE_ENDIAN)
    buffer.put("RIFF".toByteArray(Charsets.US_ASCII))
    buffer.putInt(36 + dataSize)
    buffer.put("WAVE".toByteArray(Charsets.US_ASCII))
    buffer.put("fmt ".toByteArray(Charsets.US_ASCII))
    buffer.putInt(16)
    buffer.putShort(1) // PCM
    buffer.putShort(1) // mono
    buffer.putInt(sampleRate)
    buffer.putInt(Math.multiplyExact(sampleRate, 2)) // byte rate
    buffer.putShort(2) // block alignment
    buffer.putShort(16) // bits per sample
    buffer.put("data".toByteArray(Charsets.US_ASCII))
    buffer.putInt(dataSize)
    for (sample in samples) buffer.putShort(sample)
    return buffer.array()
  }
}

/** Throttles frame RMS readings to at most one normalized level emission per `minIntervalMs`. */
internal class LevelThrottle(private val minIntervalMs: Long = Wav.LEVEL_INTERVAL_MS) {
  init {
    require(minIntervalMs >= 0L) { "minIntervalMs must be non-negative" }
  }

  private var hasSent = false
  private var lastSentMs = 0L

  fun next(rms: Double, nowMs: Long): Double? {
    if (hasSent && nowMs >= lastSentMs && nowMs - lastSentMs < minIntervalMs) return null
    hasSent = true
    lastSentMs = nowMs
    return Wav.rmsToLevel(rms)
  }
}
