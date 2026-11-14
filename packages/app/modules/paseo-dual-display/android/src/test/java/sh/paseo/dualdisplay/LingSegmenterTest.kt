package sh.paseo.dualdisplay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.PI
import kotlin.math.sin

class LingSegmenterTest {
  @Test fun `silence does not produce a request`() {
    val chunks = mutableListOf<Segment>()
    val segmenter = Segmenter().apply { onSegment = { chunks.add(it) } }
    segmenter.feed(ShortArray(32000))
    segmenter.flush()
    assertTrue(chunks.isEmpty())
  }

  @Test fun `speech followed by silence produces an ordered segment`() {
    val chunks = mutableListOf<Segment>()
    val segmenter = Segmenter().apply { onSegment = { chunks.add(it) } }
    segmenter.feed(ShortArray(12000))
    val speech = ShortArray(24000) { i ->
      val envelope = if ((i / 1600) % 3 == 0) 0.15 else 1.0
      (8000 * envelope * sin(2 * PI * 220 * i / 16000)).toInt().toShort()
    }
    segmenter.feed(speech)
    segmenter.feed(ShortArray(16000))
    segmenter.flush()
    assertEquals(1, chunks.size)
    assertEquals(1, chunks[0].index)
    assertTrue(chunks[0].samples.size > 16000)
  }

  @Test fun `quiet speech is retained`() {
    val chunks = mutableListOf<Segment>()
    val segmenter = Segmenter().apply { onSegment = { chunks.add(it) } }
    segmenter.feed(ShortArray(12000))
    val speech = ShortArray(32000) { i ->
      val envelope = if ((i / 1600) % 3 == 0) 0.15 else 1.0
      (280 * envelope * sin(2 * PI * 220 * i / 16000)).toInt().toShort()
    }
    segmenter.feed(speech)
    segmenter.feed(ShortArray(16000))
    segmenter.flush()
    assertEquals(1, chunks.size)
    assertTrue(chunks[0].samples.size >= 30000)
  }

  @Test fun `wav fallback preserves samples and sample rate`() {
    val wav = Wav.bytes(shortArrayOf(1, -2))
    assertEquals("RIFF", String(wav.copyOfRange(0, 4)))
    val reader = ByteBuffer.wrap(wav).order(ByteOrder.LITTLE_ENDIAN)
    assertEquals(16000, reader.getInt(24))
    assertEquals(4, reader.getInt(40))
    assertEquals(1, reader.getShort(44).toInt())
    assertEquals(-2, reader.getShort(46).toInt())
  }
}
