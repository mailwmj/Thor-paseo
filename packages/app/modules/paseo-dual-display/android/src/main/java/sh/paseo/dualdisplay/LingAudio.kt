package sh.paseo.dualdisplay

import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.sqrt

/** Encoded audio ready to send to Ling, together with its MIME type. */
internal data class Clip(
  val bytes: ByteArray,
  val mimeType: String,
)

/** Small PCM helpers shared by the segmenter and Ling's WAV fallback. */
internal object Wav {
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
