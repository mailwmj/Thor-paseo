package sh.paseo.dualdisplay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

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

  @Test fun `gain enforces 24 dB ceiling and 0 dB floor on loud speech`() {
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

  @Test fun `low -55 dBFS multi-frequency syllables with soft consonant dips keep smooth gain and waveform fidelity`() {
    val processor = DigitalGainProcessor()
    val noiseAmp = LingDigitalGain.dbToLinear(-68.0) * 32768.0 / 0.6736
    val carrierRms = sqrt((0.55 * 0.55 + 0.35 * 0.35 + 0.25 * 0.25) / 2.0)
    val speechScale = LingDigitalGain.dbToLinear(-55.0) * 32768.0 / carrierRms

    fun roomNoiseFrame(startIdx: Int): ShortArray = ShortArray(Segmenter.FRAME) { k ->
      val i = startIdx + k
      val v = 0.55 * sin(2 * PI * 73.0 * i / Segmenter.RATE) +
        0.55 * sin(2 * PI * 197.0 * i / Segmenter.RATE) +
        0.55 * sin(2 * PI * 521.0 * i / Segmenter.RATE)
      (noiseAmp * v).toInt().coerceIn(-32767, 32767).toShort()
    }

    var cursor = 0
    repeat(15) {
      processor.process(roomNoiseFrame(cursor))
      cursor += Segmenter.FRAME
    }

    val rawSpeech = ArrayList<Short>()
    val boostedSpeech = ArrayList<Short>()
    val appliedGains = ArrayList<Double>()
    val freqs = doubleArrayOf(165.0, 205.0, 148.0, 190.0)
    for (frameIdx in 0 until 24) {
      val f0 = freqs[frameIdx % freqs.size]
      // Every 4th frame dips -5.5 dB (~-60.5 dBFS) to model a soft consonant or transition.
      val dip = if (frameIdx % 4 == 3) 0.53 else 1.0
      val noise = roomNoiseFrame(cursor)
      val raw = ShortArray(Segmenter.FRAME) { k ->
        val t = (cursor + k).toDouble() / Segmenter.RATE
        val carrier = 0.55 * sin(2 * PI * f0 * t) +
          0.35 * sin(2 * PI * (2.5 * f0) * t) +
          0.25 * sin(2 * PI * (5.0 * f0) * t)
        (speechScale * dip * carrier + noise[k]).toInt().coerceIn(-32767, 32767).toShort()
      }
      cursor += Segmenter.FRAME
      val boosted = processor.process(raw)
      appliedGains.add(processor.state.appliedGainDb)
      for (s in raw) rawSpeech.add(s)
      for (s in boosted) boostedSpeech.add(s)
    }

    // Wait for initial attack (~120 ms = 4 frames), then check gain stability across -60.5 dBFS dips.
    val settledMinGain = appliedGains.drop(4).minOrNull() ?: 0.0
    assertTrue("expected settled gain to hold across consonant dips, got min=$settledMinGain", settledMinGain >= 23.0)

    val startSample = 5 * Segmenter.FRAME
    val expectedGain = 10.0.pow(processor.state.appliedGainDb / 20.0)
    var cross = 0.0
    var normRaw = 0.0
    var normOut = 0.0
    val sampleRatios = ArrayList<Double>()
    for (i in startSample until rawSpeech.size) {
      val r = rawSpeech[i].toDouble()
      val o = boostedSpeech[i].toDouble()
      assertTrue(abs(boostedSpeech[i].toInt()) < 32767)
      cross += r * o
      normRaw += r * r
      normOut += o * o
      if (abs(r) > 40.0) {
        assertEquals(r > 0.0, o >= 0.0)
        sampleRatios.add(o / r)
      }
    }
    val pearson = cross / sqrt(normRaw * normOut)
    sampleRatios.sort()
    val medianRatio = sampleRatios[sampleRatios.size / 2]
    assertTrue("expected waveform correlation > 0.99, got $pearson", pearson > 0.99)
    assertEquals(expectedGain, medianRatio, expectedGain * 0.05)
  }
}
