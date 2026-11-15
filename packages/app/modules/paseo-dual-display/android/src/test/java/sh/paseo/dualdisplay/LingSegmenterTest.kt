package sh.paseo.dualdisplay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

class LingSegmenterTest {
  private fun ambientNoise(size: Int, amplitude: Double = 65.0): ShortArray {
    // Mix incommensurate harmonics above and below 100 Hz to model steady -57 dBFS room noise.
    return ShortArray(size) { i ->
      val v = 0.55 * sin(2 * PI * 73.0 * i / 16000) +
        0.55 * sin(2 * PI * 197.0 * i / 16000) +
        0.55 * sin(2 * PI * 521.0 * i / 16000)
      (amplitude * v).toInt().toShort()
    }
  }

  private fun modulatedSpeechWithNoise(
    size: Int,
    speechAmp: Double,
    noiseAmp: Double = 65.0,
    freqHz: Double = 220.0,
  ): ShortArray {
    val noise = ambientNoise(size, noiseAmp)
    return ShortArray(size) { i ->
      val envelope = if ((i / 1600) % 3 == 0) 0.15 else 1.0
      val s = speechAmp * envelope * sin(2 * PI * freqHz * i / 16000) + noise[i]
      s.toInt().coerceIn(-32767, 32767).toShort()
    }
  }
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

  @Test fun `rmsToLevel maps silence, speech, and overload onto 0 to 1`() {
    assertEquals(0.0, Wav.rmsToLevel(0.0), 1e-6)
    assertEquals(0.0, Wav.rmsToLevel(-0.1), 1e-6)
    assertEquals(0.0, Wav.rmsToLevel(Double.NaN), 1e-6)
    assertEquals(0.0, Wav.rmsToLevel(0.001), 1e-6)
    val mid = Wav.rmsToLevel(0.04) // ~-28 dBFS: mid speech
    assertTrue(mid in 0.45..0.7)
    assertEquals(1.0, Wav.rmsToLevel(0.35), 1e-6) // > -10 dBFS clamps cleanly
    assertEquals(1.0, Wav.rmsToLevel(1.0), 1e-6)
  }

  @Test fun `level throttle limits emission rate and forwards first frame`() {
    val throttle = LevelThrottle(minIntervalMs = 66L)
    val first = throttle.next(0.04, 100L)
    assertNotNull(first)
    assertTrue(first!! > 0.0)
    assertNull(throttle.next(0.2, 130L))
    assertNull(throttle.next(0.2, 165L))
    val second = throttle.next(0.35, 166L)
    assertNotNull(second)
    assertEquals(1.0, second!!, 1e-6)
  }

  @Test fun `segmenter emits per-frame rms while feeding`() {
    val seen = mutableListOf<Double>()
    val segmenter = Segmenter().apply { onRms = { seen.add(it) } }
    segmenter.feed(ShortArray(960) { 1000 })
    assertEquals(2, seen.size)
    assertTrue(seen.all { it > 0.02 })
    segmenter.flush()
    assertEquals(2, seen.size)
  }

  @Test fun `rmsToDb converts zero to silence floor and positive rms to dBFS`() {
    assertEquals(Wav.SILENCE_DB, Wav.rmsToDb(0.0), 1e-6)
    assertEquals(Wav.SILENCE_DB, Wav.rmsToDb(-0.5), 1e-6)
    assertEquals(Wav.SILENCE_DB, Wav.rmsToDb(Double.NaN), 1e-6)
    assertEquals(0.0, Wav.rmsToDb(1.0), 1e-6)
    assertEquals(-20.0, Wav.rmsToDb(0.1), 1e-6)
  }

  @Test fun `expanded pre-roll preserves 300ms before speech onset and trims earlier lead-in`() {
    assertEquals(0.30, Segmenter.PRE_ROLL, 1e-6)
    val chunks = mutableListOf<Segment>()
    val segmenter = Segmenter().apply { onSegment = { chunks.add(it) } }
    // 150 ms of marker 5 outside the 300 ms pre-roll window, then 300 ms of marker 17 inside it.
    segmenter.feed(ShortArray(5 * Segmenter.FRAME) { 5 })
    segmenter.feed(ShortArray(10 * Segmenter.FRAME) { 17 })
    val speech = ShortArray(24000) { i ->
      val envelope = if ((i / 1600) % 3 == 0) 0.15 else 1.0
      (8000 * envelope * sin(2 * PI * 220 * i / 16000)).toInt().toShort()
    }
    segmenter.feed(speech)
    segmenter.feed(ShortArray(16000))
    segmenter.flush()

    assertEquals(1, chunks.size)
    assertEquals(0.15, chunks[0].start, 1e-6)
    val retainedPreRoll = chunks[0].samples.copyOfRange(0, 10 * Segmenter.FRAME)
    assertTrue(retainedPreRoll.all { it == 17.toShort() })
  }

  @Test fun `first segment captures immediate frame-zero speech without loss`() {
    val chunks = mutableListOf<Segment>()
    val segmenter = Segmenter().apply { onSegment = { chunks.add(it) } }
    val speech = ShortArray(24000) { i ->
      val envelope = if ((i / 1600) % 3 == 0) 0.2 else 1.0
      (8000 * envelope * sin(2 * PI * 220 * i / 16000)).toInt().toShort()
    }
    segmenter.feed(speech)
    segmenter.feed(ShortArray(16000))
    segmenter.flush()

    assertEquals(1, chunks.size)
    assertEquals(0.0, chunks[0].start, 1e-6)
    for (i in 0 until Segmenter.FRAME) {
      assertEquals(speech[i], chunks[0].samples[i])
    }
  }

  @Test fun `stats tracks noise floor, speech percentiles, emitted, and discarded segments`() {
    val segmenter = Segmenter()
    val emptyStats = segmenter.stats()
    assertNull(emptyStats.noiseFloorDbfs)
    assertNull(emptyStats.speechMedianDbfs)
    assertEquals(0, emptyStats.emittedSegments)
    assertEquals(0, emptyStats.discardedSegments)

    // Steady constant tone above threshold should be rejected as non-speech noise (discarded = 1).
    segmenter.feed(ShortArray(12000))
    segmenter.feed(ShortArray(19200) { i -> (600 * sin(2 * PI * 220 * i / 16000)).toInt().toShort() })
    segmenter.feed(ShortArray(16000))

    // Envelope-modulated voice burst should be emitted cleanly (emitted = 1).
    val speech = ShortArray(24000) { i ->
      val envelope = if ((i / 1600) % 3 == 0) 0.15 else 1.0
      (8000 * envelope * sin(2 * PI * 220 * i / 16000)).toInt().toShort()
    }
    segmenter.feed(speech)
    segmenter.feed(ShortArray(16000))
    segmenter.flush()

    val stats = segmenter.stats()
    assertEquals(1, stats.discardedSegments)
    assertEquals(1, stats.emittedSegments)
    assertNotNull(stats.noiseFloorDbfs)
    assertNotNull(stats.speechMedianDbfs)
    assertNotNull(stats.speechP90Dbfs)
    assertTrue(stats.noiseFloorDbfs!! < -70.0)
    assertEquals(Segmenter.MIN_THRESHOLD_DB, stats.thresholdDbfs, 0.5)
    assertFalse(stats.tailRule4Used)
    assertTrue(stats.speechP90Dbfs!! >= stats.speechMedianDbfs!!)
  }

  @Test fun `flush emits final segment immediately on release without waiting for pause threshold`() {
    val chunks = mutableListOf<Segment>()
    val segmenter = Segmenter().apply { onSegment = { chunks.add(it) } }
    segmenter.feed(ShortArray(12000))
    val firstSpeech = ShortArray(24000) { i ->
      val envelope = if ((i / 1600) % 3 == 0) 0.15 else 1.0
      (8000 * envelope * sin(2 * PI * 220 * i / 16000)).toInt().toShort()
    }
    segmenter.feed(firstSpeech)
    segmenter.feed(ShortArray(16000))
    assertEquals(1, chunks.size)

    // Second utterance stops right at release (zero trailing pause frames before flush).
    val finalSpeech = ShortArray(16000) { i ->
      val envelope = if ((i / 1600) % 3 == 0) 0.15 else 1.0
      (8000 * envelope * sin(2 * PI * 220 * i / 16000)).toInt().toShort()
    }
    segmenter.feed(finalSpeech)
    assertEquals(1, chunks.size)

    segmenter.flush()
    assertEquals(2, chunks.size)
    assertEquals(2, chunks[1].index)
    val stats = segmenter.stats()
    assertEquals(2, stats.emittedSegments)
    assertTrue(stats.tailRule4Used)
  }

  @Test fun `quiet -48 dBFS speech over -57 dBFS noise floor cuts segment cleanly`() {
    val chunks = mutableListOf<Segment>()
    val segmenter = Segmenter().apply { onSegment = { chunks.add(it) } }
    // ~0.75 s of -57 dBFS room noise establishes noise floor (~ -57 dBFS) -> gate (~ -51 dBFS).
    segmenter.feed(ambientNoise(12000, amplitude = 69.0))
    // 1.5 s of -48 dBFS speech modulated over the -57 dBFS ambient floor.
    segmenter.feed(modulatedSpeechWithNoise(24000, speechAmp = 185.0, noiseAmp = 69.0))
    // 1.0 s trailing room noise closes the segment cleanly on pause.
    segmenter.feed(ambientNoise(16000, amplitude = 69.0))
    segmenter.flush()

    assertEquals(1, chunks.size)
    val stats = segmenter.stats()
    assertEquals(1, stats.emittedSegments)
    assertEquals(0, stats.discardedSegments)
    assertTrue(stats.noiseFloorDbfs!! in -58.5..-55.5)
    assertTrue(stats.thresholdDbfs in -52.5..-49.5)
  }

  @Test fun `relative isSteady rejects constant -50 dBFS hum over -57 dBFS floor while rumble check isolates excess energy`() {
    val chunks = mutableListOf<Segment>()
    val segmenter = Segmenter().apply { onSegment = { chunks.add(it) } }
    // Establish -57 dBFS low-frequency rumble noise floor (mostly 45 Hz).
    val rumbleFloor = ShortArray(12000) { i ->
      (65.0 * sin(2 * PI * 45.0 * i / 16000)).toInt().toShort()
    }
    segmenter.feed(rumbleFloor)
    // Steady constant -49 dBFS tone over the floor -> still discarded by isSteady.
    val steadyHum = ShortArray(19200) { i ->
      val v = 160.0 * sin(2 * PI * 220.0 * i / 16000) + 65.0 * sin(2 * PI * 45.0 * i / 16000)
      v.toInt().toShort()
    }
    segmenter.feed(steadyHum)
    segmenter.feed(rumbleFloor)
    assertEquals(0, chunks.size)
    assertEquals(1, segmenter.stats().discardedSegments)

    // -48 dBFS 220 Hz speech atop the same 45 Hz -57 dBFS rumble floor still clears isRumble.
    val speechOverRumble = ShortArray(24000) { i ->
      val envelope = if ((i / 1600) % 3 == 0) 0.15 else 1.0
      val v = 185.0 * envelope * sin(2 * PI * 220.0 * i / 16000) + 65.0 * sin(2 * PI * 45.0 * i / 16000)
      v.toInt().toShort()
    }
    segmenter.feed(speechOverRumble)
    segmenter.feed(rumbleFloor)
    segmenter.flush()
    assertEquals(1, chunks.size)
  }

  @Test fun `flush emits 0_8 s low-level final utterance and skips strict isWord and minSpeech filters`() {
    val chunks = mutableListOf<Segment>()
    val segmenter = Segmenter().apply { onSegment = { chunks.add(it) } }
    segmenter.feed(ambientNoise(12000, amplitude = 69.0))
    // 0.8 s (12800 samples) smooth low-level final vowel at -48 dBFS right before button release.
    val finalLowUtterance = ShortArray(12800) { i ->
      val v = 185.0 * sin(2 * PI * 220.0 * (i % 16000) / 16000) +
        (69.0 * (0.55 * sin(2 * PI * 73.0 * i / 16000) +
          0.55 * sin(2 * PI * 197.0 * i / 16000) +
          0.55 * sin(2 * PI * 521.0 * i / 16000)))
      v.toInt().coerceIn(-32767, 32767).toShort()
    }
    segmenter.feed(finalLowUtterance)
    assertEquals(0, chunks.size)

    segmenter.flush()
    assertEquals(1, chunks.size)
    val stats = segmenter.stats()
    assertEquals(1, stats.emittedSegments)
    assertTrue(stats.tailRule4Used)
  }

  @Test fun `flush still drops clicks shorter than 0_1 s above threshold`() {
    val chunks = mutableListOf<Segment>()
    val segmenter = Segmenter().apply { onSegment = { chunks.add(it) } }
    segmenter.feed(ambientNoise(12000, amplitude = 69.0))
    // Only 2 frames (60 ms < 100 ms) exceed threshold before release.
    segmenter.feed(ShortArray(960) { i -> (8000 * sin(2 * PI * 220 * i / 16000)).toInt().toShort() })
    segmenter.flush()

    assertTrue(chunks.isEmpty())
    val stats = segmenter.stats()
    assertEquals(0, stats.emittedSegments)
    assertEquals(1, stats.discardedSegments)
    assertFalse(stats.tailRule4Used)
  }

  @Test fun `realistic -55 dBFS multi-frequency modulated pulse speech over -68 dBFS floor emits unclipped correlated PCM`() {
    val noiseAmp = LingDigitalGain.dbToLinear(-68.0) * 32768.0 / 0.6736
    val phraseDurSamples = (1.23 * Segmenter.RATE).toInt()
    val rawPhrase = DoubleArray(phraseDurSamples)
    val freqs = doubleArrayOf(165.0, 215.0, 145.0, 190.0, 240.0, 175.0)
    val vowelLen = (0.16 * Segmenter.RATE).toInt()
    val dipLen = (0.045 * Segmenter.RATE).toInt()
    val syllLen = vowelLen + dipLen
    for (i in 0 until phraseDurSamples) {
      val sIdx = i / syllLen
      val pos = i % syllLen
      val f0 = freqs[sIdx % freqs.size]
      val weight = 0.75 + 0.50 * ((sIdx % 3) / 2.0)
      val env = if (pos < vowelLen) {
        weight * sin(PI * pos / vowelLen).pow(0.45)
      } else {
        0.15
      }
      val t = i.toDouble() / Segmenter.RATE
      val carrier = 0.55 * sin(2 * PI * f0 * t) +
        0.30 * sin(2 * PI * (3.0 * f0) * t) +
        0.15 * sin(2 * PI * (5.5 * f0) * t)
      rawPhrase[i] = env * carrier
    }
    val frameRmsList = ArrayList<Double>()
    var offset = 0
    while (offset + Segmenter.FRAME <= rawPhrase.size) {
      var sum = 0.0
      for (k in offset until offset + Segmenter.FRAME) sum += rawPhrase[k] * rawPhrase[k]
      frameRmsList.add(sqrt(sum / Segmenter.FRAME))
      offset += Segmenter.FRAME
    }
    frameRmsList.sort()
    val medianRawRms = frameRmsList[frameRmsList.size / 2]
    val speechScale = (LingDigitalGain.dbToLinear(-55.0) * 32768.0) / medianRawRms

    val preNoise = ambientNoise((0.6 * Segmenter.RATE).toInt(), amplitude = noiseAmp)
    val midNoise = ambientNoise(phraseDurSamples, amplitude = noiseAmp)
    val postNoise = ambientNoise((0.8 * Segmenter.RATE).toInt(), amplitude = noiseAmp)
    val speechSamples = ShortArray(phraseDurSamples) { i ->
      (rawPhrase[i] * speechScale + midNoise[i]).toInt().coerceIn(-32767, 32767).toShort()
    }
    val fullInput = preNoise + speechSamples + postNoise
    val wholeSamples = (fullInput.size / Segmenter.FRAME) * Segmenter.FRAME

    val gain = DigitalGainProcessor()
    val chunks = mutableListOf<Segment>()
    val segmenter = Segmenter().apply { onSegment = { chunks.add(it) } }
    val boostedAll = ShortArray(wholeSamples)
    var pos = 0
    while (pos < wholeSamples) {
      val slice = fullInput.copyOfRange(pos, pos + Segmenter.FRAME)
      val boosted = gain.process(slice)
      System.arraycopy(boosted, 0, boostedAll, pos, Segmenter.FRAME)
      segmenter.feed(boosted)
      pos += Segmenter.FRAME
    }
    segmenter.flush()

    assertEquals(1, chunks.size)
    val stats = segmenter.stats()
    assertEquals(1, stats.emittedSegments)
    assertEquals(0, stats.discardedSegments)

    val emitted = chunks[0]
    val segStartSample = Math.round(emitted.start * Segmenter.RATE / Segmenter.FRAME).toInt() * Segmenter.FRAME
    assertTrue(emitted.samples.size >= phraseDurSamples)
    for (i in emitted.samples.indices) {
      assertTrue("PCM saturated or clipped at $i: ${emitted.samples[i]}", abs(emitted.samples[i].toInt()) < 32767)
      assertEquals(boostedAll[segStartSample + i], emitted.samples[i])
    }

    // Active speech window after gain attack settling: verify correlation and gain scaling vs raw PCM.
    val activeStartInSeg = preNoise.size - segStartSample + (0.35 * Segmenter.RATE).toInt()
    val activeEndInSeg = minOf(emitted.samples.size, preNoise.size - segStartSample + phraseDurSamples - (0.15 * Segmenter.RATE).toInt())
    assertTrue(activeEndInSeg - activeStartInSeg > 4000)
    val expectedLinearGain = 10.0.pow(gain.stats().effectiveGainDb / 20.0)
    var dot = 0.0
    var normRaw = 0.0
    var normBoost = 0.0
    val ratios = ArrayList<Double>()
    for (i in activeStartInSeg until activeEndInSeg) {
      val r = fullInput[segStartSample + i].toDouble()
      val b = emitted.samples[i].toDouble()
      dot += r * b
      normRaw += r * r
      normBoost += b * b
      if (abs(r) > 45.0) ratios.add(b / r)
    }
    val pearson = dot / sqrt(normRaw * normBoost)
    ratios.sort()
    val medianRatio = ratios[ratios.size / 2]
    assertTrue("expected boosted vs raw correlation > 0.985, got $pearson", pearson > 0.985)
    assertEquals(expectedLinearGain, medianRatio, expectedLinearGain * 0.06)

    // Pre-encode WAV serialization stays valid 16 kHz mono 16-bit LE.
    val wav = Wav.bytes(emitted.samples)
    assertEquals(44 + emitted.samples.size * 2, wav.size)
    assertEquals("RIFF", String(wav.copyOfRange(0, 4)))
  }

  @Test fun `connected TTS-style -54 dBFS speech is not false-discarded while steady tone reports discard reason`() {
    val noiseAmp = LingDigitalGain.dbToLinear(-68.0) * 32768.0 / 0.6736
    val ttsSamples = (1.8 * Segmenter.RATE).toInt()
    val rawTts = DoubleArray(ttsSamples)
    val dipLin = LingDigitalGain.dbToLinear(-5.5)
    val dipLen = (0.030 * Segmenter.RATE).toInt()
    val syllLen = (0.220 * Segmenter.RATE).toInt()
    val f0s = doubleArrayOf(155.0, 178.0, 138.0, 192.0, 148.0, 168.0)
    for (i in 0 until ttsSamples) {
      val sylIdx = i / syllLen
      val pos = i % syllLen
      val f0 = f0s[sylIdx % f0s.size]
      val env = when {
        pos < dipLen -> dipLin + (1.0 - dipLin) * (0.5 - 0.5 * kotlin.math.cos(PI * pos / dipLen))
        pos > syllLen - dipLen -> 1.0 - (1.0 - dipLin) * (0.5 - 0.5 * kotlin.math.cos(PI * (pos - (syllLen - dipLen)) / dipLen))
        else -> (0.85 + 0.30 * ((sylIdx % 5) / 4.0))
      }
      val t = i.toDouble() / Segmenter.RATE
      rawTts[i] = env * (0.55 * sin(2 * PI * f0 * t) + 0.35 * sin(2 * PI * 3 * f0 * t) + 0.25 * sin(2 * PI * 7 * f0 * t))
    }
    val fRms = ArrayList<Double>()
    var off = 0
    while (off + Segmenter.FRAME <= rawTts.size) {
      var s = 0.0
      for (k in off until off + Segmenter.FRAME) s += rawTts[k] * rawTts[k]
      fRms.add(sqrt(s / Segmenter.FRAME))
      off += Segmenter.FRAME
    }
    fRms.sort()
    val ttsScale = (LingDigitalGain.dbToLinear(-54.0) * 32768.0) / fRms[fRms.size / 2]

    val pre = ambientNoise((0.6 * Segmenter.RATE).toInt(), amplitude = noiseAmp)
    val mid = ambientNoise(ttsSamples, amplitude = noiseAmp)
    val post = ambientNoise((0.8 * Segmenter.RATE).toInt(), amplitude = noiseAmp)
    val mixedTts = ShortArray(ttsSamples) { i ->
      (rawTts[i] * ttsScale + mid[i]).toInt().coerceIn(-32767, 32767).toShort()
    }
    val stream = pre + mixedTts + post

    val gain = DigitalGainProcessor()
    val chunks = mutableListOf<Segment>()
    val discarded = mutableListOf<SegmentDiscardInfo>()
    val segmenter = Segmenter().apply {
      onSegment = { chunks.add(it) }
      onSegmentDiscarded = { discarded.add(it) }
    }
    var p = 0
    while (p + Segmenter.FRAME <= stream.size) {
      segmenter.feed(gain.process(stream.copyOfRange(p, p + Segmenter.FRAME)))
      p += Segmenter.FRAME
    }
    segmenter.flush()

    assertTrue("expected connected TTS to emit cleanly, discarded=$discarded", chunks.isNotEmpty())
    assertEquals(0, discarded.size)

    // Genuine steady constant tone must still be rejected and report `steady` reason + metrics.
    val steadyDiscards = mutableListOf<SegmentDiscardInfo>()
    val steadySeg = Segmenter().apply { onSegmentDiscarded = { steadyDiscards.add(it) } }
    steadySeg.feed(pre)
    steadySeg.feed(ShortArray(19200) { i -> (600 * sin(2 * PI * 220 * i / Segmenter.RATE)).toInt().toShort() })
    steadySeg.feed(post)
    steadySeg.flush()

    assertEquals(1, steadyDiscards.size)
    assertEquals("steady", steadyDiscards[0].reason)
    assertFalse(steadyDiscards[0].fromFlush)
    assertTrue(steadyDiscards[0].topRatio < Segmenter.steady)
  }

  @Test fun `legacyseg mode uses fixed -50 dBFS threshold and legacy steady and rumble checks`() {
    val legacySubGate = Segmenter(legacyMode = true)
    val subGateChunks = mutableListOf<Segment>()
    legacySubGate.onSegment = { subGateChunks.add(it) }
    val lowNoiseAmp = LingDigitalGain.dbToLinear(-68.0) * 32768.0 / 0.6736
    legacySubGate.feed(ambientNoise(12000, amplitude = lowNoiseAmp))
    // -54 dBFS modulated speech sits below fixed 0.003 (~-50.5 dBFS) gate, so legacy mode stays silent.
    val speechMinus54Amp = LingDigitalGain.dbToLinear(-54.0) * 32768.0 * sqrt(2.0)
    legacySubGate.feed(modulatedSpeechWithNoise(24000, speechAmp = speechMinus54Amp, noiseAmp = lowNoiseAmp))
    legacySubGate.feed(ambientNoise(16000, amplitude = lowNoiseAmp))
    legacySubGate.flush()

    assertTrue(subGateChunks.isEmpty())
    assertEquals(Wav.rmsToDb(Segmenter.threshold), legacySubGate.stats().thresholdDbfs, 1e-6)

    // Modulated -44 dBFS speech passes legacy gate while steady 220 Hz tone is rejected as steady.
    val legacyActive = Segmenter(legacyMode = true)
    val emitted = mutableListOf<Segment>()
    val discarded = mutableListOf<SegmentDiscardInfo>()
    legacyActive.onSegment = { emitted.add(it) }
    legacyActive.onSegmentDiscarded = { discarded.add(it) }
    legacyActive.feed(ambientNoise(12000, amplitude = lowNoiseAmp))
    legacyActive.feed(ShortArray(19200) { i -> (600 * sin(2 * PI * 220 * i / Segmenter.RATE)).toInt().toShort() })
    legacyActive.feed(ambientNoise(16000, amplitude = lowNoiseAmp))
    legacyActive.feed(modulatedSpeechWithNoise(24000, speechAmp = 280.0, noiseAmp = lowNoiseAmp))
    legacyActive.feed(ambientNoise(16000, amplitude = lowNoiseAmp))
    legacyActive.flush()

    assertEquals(1, emitted.size)
    assertEquals(1, discarded.size)
    assertEquals("steady", discarded[0].reason)
    assertFalse(legacyActive.stats().tailRule4Used)
  }
}
