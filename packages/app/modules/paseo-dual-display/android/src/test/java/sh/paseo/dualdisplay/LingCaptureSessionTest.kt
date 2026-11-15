package sh.paseo.dualdisplay

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.file.Files
import java.util.Collections
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.PI
import kotlin.math.sin

class LingCaptureSessionTest {
  private fun ambientFrames(frameCount: Int, amplitude: Double = 69.0): List<ShortArray> {
    var phaseIdx = 0
    return List(frameCount) {
      ShortArray(Segmenter.FRAME) {
        val i = phaseIdx++
        val v = 0.55 * sin(2 * PI * 73.0 * i / 16000) +
          0.55 * sin(2 * PI * 197.0 * i / 16000) +
          0.55 * sin(2 * PI * 521.0 * i / 16000)
        (amplitude * v).toInt().toShort()
      }
    }
  }

  private fun speechFrames(frameCount: Int, amplitude: Double = 185.0): List<ShortArray> {
    var sampleIdx = 0
    return List(frameCount) {
      ShortArray(Segmenter.FRAME) {
        val i = sampleIdx++
        val envelope = if ((i / 1600) % 3 == 0) 0.15 else 1.0
        (amplitude * envelope * sin(2 * PI * 220.0 * i / 16000)).toInt().toShort()
      }
    }
  }

  private class ScriptedPcmSource(
    private val frames: List<ShortArray>,
    private val onBeforeRead: (frameIndex: Int, elapsedMs: Long) -> Unit = { _, _ -> },
  ) : PcmSource {
    var elapsedMs = 0L
    var readFrames = 0
    var stopped = false
    private var cursor = 0

    override fun read(buffer: ShortArray): Int {
      onBeforeRead(cursor, elapsedMs)
      if (stopped || cursor >= frames.size) return PcmSource.EOF
      val frame = frames[cursor++]
      val n = minOf(buffer.size, frame.size)
      System.arraycopy(frame, 0, buffer, 0, n)
      readFrames += 1
      elapsedMs += 30L
      return n
    }

    override fun stopImmediate() {
      stopped = true
    }
  }

  @Test fun `stop records 400 ms post-release tail before halting audio source`() {
    // 300 ms ambient + 300 ms speech before release, plus 250 ms trailing speech + 250 ms ambient after release.
    val preRelease = ambientFrames(10) + speechFrames(10)
    val postRelease = speechFrames(8) + ambientFrames(12)
    val allFrames = preRelease + postRelease

    lateinit var tail: ReleaseTailController
    lateinit var source: ScriptedPcmSource
    var stopFrame = -1
    source = ScriptedPcmSource(allFrames) { idx, _ ->
      if (idx == 20) {
        stopFrame = idx
        tail.requestStop()
      }
    }
    tail = ReleaseTailController(400L) { source.elapsedMs }

    val emitted = mutableListOf<Segment>()
    val outcome = LingCaptureRunner.run(source = source, tail = tail) { emitted.add(it) }

    assertEquals(20, stopFrame)
    assertTrue(source.stopped)
    // With 30 ms per frame and 400 ms tail, ~14 post-release frames (>= 400 ms) are captured before stopping.
    val tailFramesRead = source.readFrames - stopFrame
    assertTrue("expected ~400 ms tail (13..15 frames), read $tailFramesRead", tailFramesRead in 13..15)
    assertEquals(1, emitted.size)
    // 10 speech frames before stop + 8 after stop -> captured segment spans post-release speech too.
    assertTrue(emitted[0].samples.size >= 24 * Segmenter.FRAME)
    assertFalse(outcome.usedFallback)
  }

  @Test fun `short-press cancel stops immediately without recording any post-release tail`() {
    val frames = speechFrames(40)
    lateinit var tail: ReleaseTailController
    lateinit var source: ScriptedPcmSource
    source = ScriptedPcmSource(frames) { idx, _ ->
      if (idx == 7) { // ~210 ms short press (< 350 ms)
        tail.requestCancel()
        source.stopImmediate()
      }
    }
    tail = ReleaseTailController(400L) { source.elapsedMs }

    val emitted = mutableListOf<Segment>()
    val outcome = LingCaptureRunner.run(source = source, tail = tail) { emitted.add(it) }

    assertTrue(tail.isCancelled)
    assertFalse(tail.shouldFlush)
    assertTrue(source.stopped)
    assertEquals(7, source.readFrames)
    assertTrue(emitted.isEmpty())
    assertFalse(outcome.usedFallback)
    assertEquals(0, outcome.stats.emittedSegments)
  }

  @Test fun `cancel aborts active post-release tail immediately`() {
    val frames = speechFrames(40)
    lateinit var tail: ReleaseTailController
    lateinit var source: ScriptedPcmSource
    source = ScriptedPcmSource(frames) { idx, _ ->
      if (idx == 15) tail.requestStop()
      if (idx == 17) {
        tail.requestCancel()
        source.stopImmediate()
      }
    }
    tail = ReleaseTailController(400L) { source.elapsedMs }

    val emitted = mutableListOf<Segment>()
    LingCaptureRunner.run(source = source, tail = tail) { emitted.add(it) }

    assertEquals(17, source.readFrames)
    assertTrue(emitted.isEmpty())
  }

  @Test fun `fallback emits whole session when segments is 0 and discarded above 0`() {
    // Two constant -46 dBFS tones separated by > 0.6 s pause -> Segmenter rejects both via isSteady
    // (`segments = 0`, `discarded = 2`), triggering whole-session fallback.
    val steadyAmp = 230.0
    fun steadyTone(frames: Int): List<ShortArray> {
      var sampleIdx = 0
      return List(frames) {
        ShortArray(Segmenter.FRAME) {
          val i = sampleIdx++
          (steadyAmp * sin(2 * PI * 220.0 * i / 16000)).toInt().toShort()
        }
      }
    }
    val frames = ambientFrames(15) + steadyTone(35) + ambientFrames(25) + steadyTone(35) + ambientFrames(25)
    lateinit var tail: ReleaseTailController
    lateinit var source: ScriptedPcmSource
    source = ScriptedPcmSource(frames)
    tail = ReleaseTailController(400L) { source.elapsedMs }

    val emitted = mutableListOf<Segment>()
    val outcome = LingCaptureRunner.run(source = source, tail = tail) { emitted.add(it) }

    assertEquals(0, outcome.stats.emittedSegments)
    assertTrue(outcome.stats.discardedSegments >= 1)
    assertTrue(outcome.usedFallback)
    assertEquals(1, emitted.size)
    assertEquals(1, emitted[0].index)
    assertEquals(frames.size * Segmenter.FRAME, emitted[0].samples.size)
  }

  @Test fun `pure silence emits neither normal segment nor fallback`() {
    val source = ScriptedPcmSource(List(30) { ShortArray(Segmenter.FRAME) })
    val tail = ReleaseTailController(400L) { source.elapsedMs }
    val emitted = mutableListOf<Segment>()
    val outcome = LingCaptureRunner.run(source = source, tail = tail) { emitted.add(it) }

    assertEquals(0, outcome.stats.emittedSegments)
    assertEquals(0, outcome.stats.discardedSegments)
    assertFalse(outcome.usedFallback)
    assertTrue(emitted.isEmpty())
  }

  @Test fun `fallback selector enforces 30s limit and picks highest energy window`() {
    val maxSamples = 30 * Segmenter.RATE
    // Total 45 s: high energy speech burst strictly at [32s..38s] -> expects trailing 30 s [15s..45s].
    val totalTailSpeech = ShortArray(45 * Segmenter.RATE) { i ->
      if (i in (32 * Segmenter.RATE) until (38 * Segmenter.RATE)) 4000 else 20
    }
    val tailSlice = LingSessionFallback.selectBestSlice(totalTailSpeech, maxSamples)
    assertEquals(maxSamples, tailSlice.size)
    assertArrayEquals(
      totalTailSpeech.copyOfRange(15 * Segmenter.RATE, 45 * Segmenter.RATE),
      tailSlice,
    )

    // Total 45 s: speech burst only at [2s..8s] -> picks [0s..30s] containing all speech energy.
    val earlySpeech = ShortArray(45 * Segmenter.RATE) { i ->
      if (i in (2 * Segmenter.RATE) until (8 * Segmenter.RATE)) 4000 else 20
    }
    val earlySlice = LingSessionFallback.selectBestSlice(earlySpeech, maxSamples)
    assertEquals(maxSamples, earlySlice.size)
    assertArrayEquals(earlySpeech.copyOfRange(0, maxSamples), earlySlice)

    // Equal energy everywhere -> tie breaks to the last 30 s.
    val uniform = ShortArray(45 * Segmenter.RATE) { 50 }
    val uniformSlice = LingSessionFallback.selectBestSlice(uniform, maxSamples)
    assertEquals(maxSamples, uniformSlice.size)
    assertArrayEquals(uniform.copyOfRange(15 * Segmenter.RATE, 45 * Segmenter.RATE), uniformSlice)
  }

  @Test fun `no-speech only happens when Ling returns empty for emitted or fallback segments`() {
    val executor = Executors.newSingleThreadExecutor()
    try {
      // Case 1: Fallback segment yields text -> result delivered, hasResult = true (no NO_SPEECH).
      run {
        val results = Collections.synchronizedList(mutableListOf<String>())
        val hasResult = AtomicBoolean(false)
        val completed = CountDownLatch(1)
        var completion = Triple(0, false, false)

        val coordinator = LingSegmentCoordinator(
          executor = executor,
          onPartial = {},
          onResult = { text ->
            hasResult.set(true)
            results.add(text)
          },
          onComplete = { count, cancelled, failed ->
            completion = Triple(count, cancelled, failed)
            completed.countDown()
          },
        )
        coordinator.submit(1) { "打开终端" }
        coordinator.markRecordingFinished()
        assertTrue(completed.await(5, TimeUnit.SECONDS))
        assertEquals(listOf("打开终端"), results)
        assertTrue(hasResult.get())
        assertEquals(Triple(1, false, false), completion)
      }

      // Case 2: Segment emitted (or fallback) returns blank/NONE from Ling -> hasResult stays false -> NO_SPEECH condition met.
      run {
        val hasResult = AtomicBoolean(false)
        val completed = CountDownLatch(1)
        var completion = Triple(0, false, false)

        val coordinator = LingSegmentCoordinator(
          executor = executor,
          onPartial = {},
          onResult = { hasResult.set(true) },
          onComplete = { count, cancelled, failed ->
            completion = Triple(count, cancelled, failed)
            completed.countDown()
          },
        )
        coordinator.submit(1) { null }
        coordinator.markRecordingFinished()
        assertTrue(completed.await(5, TimeUnit.SECONDS))
        assertFalse(hasResult.get())
        assertEquals(Triple(1, false, false), completion)
      }
    } finally {
      executor.shutdownNow()
    }
  }

  @Test fun `fallback callback runs before onSegment so session stats observe fallback enabled`() {
    val steadyAmp = 230.0
    fun steadyTone(frames: Int): List<ShortArray> {
      var sampleIdx = 0
      return List(frames) {
        ShortArray(Segmenter.FRAME) {
          val i = sampleIdx++
          (steadyAmp * sin(2 * PI * 220.0 * i / 16000)).toInt().toShort()
        }
      }
    }
    val frames = ambientFrames(15) + steadyTone(35) + ambientFrames(25)
    val source = ScriptedPcmSource(frames)
    val tail = ReleaseTailController(400L) { source.elapsedMs }
    val events = mutableListOf<String>()

    val outcome = LingCaptureRunner.run(
      source = source,
      tail = tail,
      onFallbackTriggered = { stats ->
        assertTrue(stats.discardedSegments >= 1)
        events.add("fallback-triggered")
      },
      onSegment = { segment ->
        events.add("segment-${segment.index}")
      },
    )

    assertTrue(outcome.usedFallback)
    assertEquals(listOf("fallback-triggered", "segment-1"), events)
  }

  @Test fun `debug audio dump defaults off and retains at most 3 newest file pairs`() {
    assertFalse(LingDebugAudioDump.isEnabled { null })
    assertFalse(LingDebugAudioDump.isEnabled { "" })
    assertFalse(LingDebugAudioDump.isEnabled { "0" })
    assertFalse(LingDebugAudioDump.isEnabled { "false" })
    assertTrue(LingDebugAudioDump.isEnabled { "1" })
    assertTrue(LingDebugAudioDump.isEnabled { " true " })

    assertEquals("aac", LingDebugAudioDump.extensionForMimeType("audio/aac"))
    assertEquals("wav", LingDebugAudioDump.extensionForMimeType("audio/wav"))

    val tempDir = Files.createTempDirectory("ling-dump-test").toFile()
    try {
      val keptExpected = mutableListOf<String>()
      for (i in 1..5) {
        val mtime = 1_700_000_000_000L + i * 10L
        val file = LingDebugAudioDump.writeAndPrune(
          dumpDir = tempDir,
          mimeType = if (i % 2 == 0) "audio/wav" else "audio/aac",
          bytes = byteArrayOf(i.toByte(), 2, 3),
          sessionId = 7L,
          segmentIndex = i,
          pcmWavBytes = byteArrayOf(9, i.toByte(), 7),
          nowMs = 1_700_000_000_000L,
        )!!
        val stem = file.nameWithoutExtension
        val pcmFile = java.io.File(tempDir, "$stem${LingDebugAudioDump.PCM_WAV_SUFFIX}")
        assertTrue(pcmFile.isFile)
        file.setLastModified(mtime)
        pcmFile.setLastModified(mtime)
        if (i >= 3) {
          keptExpected.add(file.name)
          keptExpected.add(pcmFile.name)
        }
      }

      val remaining = tempDir.listFiles()?.map { it.name }?.sorted() ?: emptyList()
      assertEquals(LingDebugAudioDump.MAX_FILES * 2, remaining.size)
      assertEquals(keptExpected.sorted(), remaining)
    } finally {
      tempDir.deleteRecursively()
    }
  }

  @Test fun `session flags default gain on and legacyseg off and obey property overrides`() {
    val defaults = LingDebugFlags.readSessionFlags { null }
    assertTrue(defaults.gainEnabled)
    assertFalse(defaults.legacySeg)

    val blanks = LingDebugFlags.readSessionFlags { "" }
    assertTrue(blanks.gainEnabled)
    assertFalse(blanks.legacySeg)

    val disabled = LingDebugFlags.readSessionFlags { key ->
      when (key) {
        LingDebugFlags.GAIN_PROP_KEY -> "0"
        LingDebugFlags.LEGACY_SEG_PROP_KEY -> "1"
        else -> null
      }
    }
    assertFalse(disabled.gainEnabled)
    assertTrue(disabled.legacySeg)

    val boolForm = LingDebugFlags.readSessionFlags { key ->
      when (key) {
        LingDebugFlags.GAIN_PROP_KEY -> " false "
        LingDebugFlags.LEGACY_SEG_PROP_KEY -> " true "
        else -> null
      }
    }
    assertFalse(boolForm.gainEnabled)
    assertTrue(boolForm.legacySeg)

    val frames = ambientFrames(15, amplitude = 20.0) + speechFrames(25, amplitude = 260.0) + ambientFrames(25, amplitude = 20.0)
    val source = ScriptedPcmSource(frames)
    val tail = ReleaseTailController(400L) { source.elapsedMs }
    val emitted = mutableListOf<Segment>()
    val outcome = LingCaptureRunner.run(
      source = source,
      tail = tail,
      gainEnabled = false,
    ) { emitted.add(it) }

    assertEquals(1, emitted.size)
    assertEquals(0.0, outcome.gainStats.effectiveGainDb, 1e-6)
    assertEquals(0.0, outcome.gainStats.maxAppliedGainDb, 1e-6)
    val maxSample = emitted[0].samples.maxOf { kotlin.math.abs(it.toInt()) }
    assertTrue("expected raw PCM without gain boost (max <= 265), got $maxSample", maxSample <= 265)
  }
}
