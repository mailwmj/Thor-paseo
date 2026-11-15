package sh.paseo.dualdisplay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.sin

class LingDigitalGainTest {
  private fun sineFrame(rmsDb: Double, size: Int = Segmenter.FRAME, freqHz: Double = 220.0): ShortArray {
    val targetRms = LingDigitalGain.dbToLinear(rmsDb)
    val amp = targetRms * 32768.0 * kotlin.math.sqrt(2.0)
    return ShortArray(size) { i ->
      (amp * sin(2 * PI * freqHz * i / Segmenter.RATE)).toInt().coerceIn(-32767, 32767).toShort()
    }
  }

  @Test fun `silence and steady ambient noise are never amplified to audible levels`() {
    val processor = DigitalGainProcessor()
    // Digital silence remains untouched at 0 dB gain.
    val zeroOut = processor.process(ShortArray(Segmenter.FRAME * 10))
    assertTrue(zeroOut.all { it == 0.toShort() })
    assertEquals(0.0, processor.stats().effectiveGainDb, 1e-6)
    assertEquals(0.0, processor.stats().maxAppliedGainDb, 1e-6)

    // Steady -57 dBFS room noise even after silence stays unamplified (< -55 dBFS).
    val noiseProcessor = DigitalGainProcessor()
    repeat(10) { noiseProcessor.process(ShortArray(Segmenter.FRAME)) }
    val noiseFrame = sineFrame(-57.0)
    var lastOutDb = -96.0
    repeat(30) {
      val out = noiseProcessor.process(noiseFrame)
      lastOutDb = Wav.rmsToDb(Wav.rms(out))
    }
    assertFalse(noiseProcessor.state.hasSpeech)
    assertEquals(0.0, noiseProcessor.stats().effectiveGainDb, 1e-6)
    assertTrue("expected room noise to stay near -57 dBFS, got $lastOutDb", lastOutDb < -55.0)
  }

  @Test fun `quiet -48 dBFS speech over -57 dBFS floor is lifted toward -26 dBFS and pauses stay quiet`() {
    val processor = DigitalGainProcessor()
    val noiseFrame = sineFrame(-57.0, freqHz = 110.0)
    val speechFrame = sineFrame(-48.0, freqHz = 220.0)

    repeat(15) { processor.process(noiseFrame) }
    var lastSpeechOutDb = -96.0
    repeat(20) {
      val out = processor.process(speechFrame)
      lastSpeechOutDb = Wav.rmsToDb(Wav.rms(out))
    }
    assertTrue("expected boosted speech near -26 dBFS, got $lastSpeechOutDb", lastSpeechOutDb in -28.0..-24.0)
    assertTrue(processor.stats().effectiveGainDb in 20.0..24.0)

    // Subsequent pause frames decay applied gain back down so background floor is not pumped.
    var pauseOutDb = 0.0
    repeat(10) {
      val out = processor.process(noiseFrame)
      pauseOutDb = Wav.rmsToDb(Wav.rms(out))
    }
    assertTrue("expected pause noise to return near -57 dBFS, got $pauseOutDb", pauseOutDb < -54.0)
  }

  @Test fun `gain enforces +24 dB ceiling and 0 dB floor on loud speech`() {
    // Whisper (-53 dBFS over -65 dBFS floor): target -26 needs +27 dB -> capped at +24 dB.
    val whisperGain = DigitalGainProcessor()
    val floor = sineFrame(-65.0, freqHz = 95.0)
    val whisper = sineFrame(-53.0, freqHz = 220.0)
    repeat(15) { whisperGain.process(floor) }
    var lastOutDb = -96.0
    repeat(20) { lastOutDb = Wav.rmsToDb(Wav.rms(whisperGain.process(whisper))) }
    assertTrue(whisperGain.stats().effectiveGainDb <= LingDigitalGain.MAX_GAIN_DB + 1e-6)
    assertTrue("expected whisper limited by +24 dB ceiling (~-29 dBFS), got $lastOutDb", lastOutDb in -31.5..-27.5)

    // Already strong speech (-18 dBFS): gain remains 0 dB (never attenuates).
    val loudGain = DigitalGainProcessor()
    val loud = sineFrame(-18.0)
    val out = loudGain.process(loud)
    assertEquals(0.0, loudGain.stats().effectiveGainDb, 1e-6)
    assertEquals(Wav.rmsToDb(Wav.rms(loud)), Wav.rmsToDb(Wav.rms(out)), 0.05)
  }

  @Test fun `soft limiter prevents clipping or wrap-around above 0 dBFS`() {
    // Normal sample below limiter knee passes through linearly.
    assertEquals(0.25, LingDigitalGain.softLimit(0.25), 1e-9)
    assertEquals(-0.25, LingDigitalGain.softLimit(-0.25), 1e-9)

    // Extreme overload stays strictly within (-1.0, 1.0) with sign preserved.
    val highPos = LingDigitalGain.softLimit(12.0)
    val highNeg = LingDigitalGain.softLimit(-12.0)
    assertTrue(highPos in 0.90..1.0)
    assertTrue(highNeg in -1.0..-0.90)

    // Ramp gain to +22 dB on quiet speech, then hit full-scale 0 dBFS input immediately.
    val processor = DigitalGainProcessor()
    val noise = sineFrame(-57.0)
    val quiet = sineFrame(-48.0)
    repeat(10) { processor.process(noise) }
    repeat(15) { processor.process(quiet) }

    val fullScale = ShortArray(Segmenter.FRAME) { i ->
      if (i % 2 == 0) 32767 else (-32767).toShort()
    }
    val out = processor.process(fullScale)
    val outDb = Wav.rmsToDb(Wav.rms(out))
    assertTrue("expected limited RMS <= 0 dBFS, got $outDb", outDb <= 0.0)
    // Polarity must never wrap across signed 16-bit bounds.
    for (i in out.indices) {
      assertTrue(abs(out[i].toInt()) <= 32767)
      if (i % 2 == 0) assertTrue(out[i] > 20000) else assertTrue(out[i] < -20000)
    }
  }
}
