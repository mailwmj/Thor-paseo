package sh.paseo.dualdisplay

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Collections
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

class LingSegmentCoordinatorTest {
  private val executor = Executors.newFixedThreadPool(3)

  @After fun tearDown() {
    executor.shutdownNow()
  }

  @Test fun `runs up to three segment requests concurrently and waits for all on complete`() {
    val active = AtomicInteger(0)
    val maxLock = Any()
    var maxActive = 0
    val threeRunning = CountDownLatch(3)
    val releaseFirstBatch = CountDownLatch(1)
    val finished = CountDownLatch(1)
    val events = Collections.synchronizedList(mutableListOf<String>())

    val coordinator = LingSegmentCoordinator(
      executor = executor,
      onPartial = { events.add("P:$it") },
      onResult = { events.add("R:$it") },
      onComplete = { count, cancelled, failed ->
        events.add("C:$count:$cancelled:$failed")
        finished.countDown()
      },
    )

    for (seg in 1..4) {
      coordinator.submit(seg) {
        val current = active.incrementAndGet()
        synchronized(maxLock) {
          maxActive = maxOf(maxActive, current)
        }
        try {
          if (seg <= 3) {
            threeRunning.countDown()
            assertTrue(releaseFirstBatch.await(5, TimeUnit.SECONDS))
          }
          "seg-$seg"
        } finally {
          active.decrementAndGet()
        }
      }
    }

    assertTrue("expected 3 segments running in parallel", threeRunning.await(5, TimeUnit.SECONDS))
    assertEquals(3, synchronized(maxLock) { maxActive })
    coordinator.markRecordingFinished()
    assertEquals(1L, finished.count)

    releaseFirstBatch.countDown()
    assertTrue("session should complete after all 4 segments finish", finished.await(5, TimeUnit.SECONDS))
    assertEquals(listOf("R:seg-1", "R:seg-2", "R:seg-3", "R:seg-4", "C:4:false:false"), events)
  }

  @Test fun `does not complete session while recording is open even when current segments finished`() {
    val firstDone = CountDownLatch(1)
    val completed = CountDownLatch(1)
    val events = Collections.synchronizedList(mutableListOf<String>())

    val coordinator = LingSegmentCoordinator(
      executor = executor,
      onPartial = { events.add("P:$it") },
      onResult = { events.add("R:$it") },
      onComplete = { count, cancelled, failed ->
        events.add("C:$count:$cancelled:$failed")
        completed.countDown()
      },
    )

    coordinator.submit(1) {
      firstDone.countDown()
      "第一段"
    }
    assertTrue(firstDone.await(5, TimeUnit.SECONDS))
    val settleDeadline = System.currentTimeMillis() + 5_000L
    while (events.isEmpty() && System.currentTimeMillis() < settleDeadline) {
      Thread.sleep(5)
    }
    assertEquals(listOf("R:第一段"), events)
    assertEquals(1L, completed.count)

    coordinator.markRecordingFinished()
    assertTrue(completed.await(5, TimeUnit.SECONDS))
    assertEquals(listOf("R:第一段", "C:1:false:false"), events)
  }

  @Test fun `caches out-of-order partials and results and emits strictly in cut order`() {
    val seg1Started = CountDownLatch(1)
    val seg2Done = CountDownLatch(1)
    val seg3PartialSent = CountDownLatch(1)
    val releaseSeg1 = CountDownLatch(1)
    val releaseSeg3 = CountDownLatch(1)
    val completed = CountDownLatch(1)
    val events = Collections.synchronizedList(mutableListOf<String>())

    val coordinator = LingSegmentCoordinator(
      executor = executor,
      onPartial = { events.add("P:$it") },
      onResult = { events.add("R:$it") },
      onComplete = { count, cancelled, failed ->
        events.add("C:$count:$cancelled:$failed")
        completed.countDown()
      },
    )

    coordinator.submit(1) { handle ->
      seg1Started.countDown()
      assertTrue(releaseSeg1.await(5, TimeUnit.SECONDS))
      handle.emitPartial("帮我")
      "帮我把右摇杆"
    }
    assertTrue(seg1Started.await(5, TimeUnit.SECONDS))

    coordinator.submit(2) { handle ->
      handle.emitPartial("on")
      handle.emitPartial("one")
      seg2Done.countDown()
      "one"
    }
    assertTrue(seg2Done.await(5, TimeUnit.SECONDS))

    coordinator.submit(3) { handle ->
      handle.emitPartial("然后")
      seg3PartialSent.countDown()
      assertTrue(releaseSeg3.await(5, TimeUnit.SECONDS))
      "然后检查一下"
    }
    assertTrue(seg3PartialSent.await(5, TimeUnit.SECONDS))

    // Segment 2 finished and Segment 3 emitted a partial, yet nothing jumped ahead of Segment 1.
    assertTrue(events.isEmpty())

    coordinator.markRecordingFinished()
    releaseSeg1.countDown()

    val deadlineMs = System.currentTimeMillis() + 5_000L
    while (events.size < 4 && System.currentTimeMillis() < deadlineMs) {
      Thread.sleep(5)
    }
    assertEquals(listOf("P:帮我", "R:帮我把右摇杆", "R:one", "P:然后"), events)

    releaseSeg3.countDown()
    assertTrue(completed.await(5, TimeUnit.SECONDS))
    assertEquals(listOf("P:帮我", "R:帮我把右摇杆", "R:one", "P:然后", "R:然后检查一下", "C:3:false:false"), events)
  }

  @Test fun `empty earlier segment unblocks cached later results`() {
    val seg2Done = CountDownLatch(1)
    val releaseSeg1 = CountDownLatch(1)
    val completed = CountDownLatch(1)
    val events = Collections.synchronizedList(mutableListOf<String>())

    val coordinator = LingSegmentCoordinator(
      executor = executor,
      onPartial = { events.add("P:$it") },
      onResult = { events.add("R:$it") },
      onComplete = { count, cancelled, failed ->
        events.add("C:$count:$cancelled:$failed")
        completed.countDown()
      },
    )

    coordinator.submit(1) {
      assertTrue(releaseSeg1.await(5, TimeUnit.SECONDS))
      null
    }
    coordinator.submit(2) {
      seg2Done.countDown()
      "第二段"
    }
    assertTrue(seg2Done.await(5, TimeUnit.SECONDS))
    assertTrue(events.isEmpty())

    coordinator.markRecordingFinished()
    releaseSeg1.countDown()
    assertTrue(completed.await(5, TimeUnit.SECONDS))
    assertEquals(listOf("R:第二段", "C:2:false:false"), events)
  }

  @Test fun `cancel aborts in-flight and queued requests and suppresses output`() {
    val startedCount = AtomicInteger(0)
    val threeActive = CountDownLatch(3)
    val seg4Ran = AtomicBoolean(false)
    val abortedSignals = AtomicInteger(0)
    val completed = CountDownLatch(1)
    val events = Collections.synchronizedList(mutableListOf<String>())
    var completionFlags = Triple(0, false, false)

    val coordinator = LingSegmentCoordinator(
      executor = executor,
      onPartial = { events.add("P:$it") },
      onResult = { events.add("R:$it") },
      onComplete = { count, cancelled, failed ->
        completionFlags = Triple(count, cancelled, failed)
        completed.countDown()
      },
    )

    for (seg in 1..4) {
      coordinator.submit(seg) { handle ->
        if (seg == 4) {
          seg4Ran.set(true)
          return@submit "seg-4"
        }
        val gate = CountDownLatch(1)
        handle.attachCancel {
          abortedSignals.incrementAndGet()
          gate.countDown()
        }
        startedCount.incrementAndGet()
        threeActive.countDown()
        gate.await(5, TimeUnit.SECONDS)
        "late-$seg"
      }
    }

    assertTrue(threeActive.await(5, TimeUnit.SECONDS))
    coordinator.cancel()
    coordinator.markRecordingFinished()

    assertTrue(completed.await(5, TimeUnit.SECONDS))
    assertEquals(3, startedCount.get())
    assertEquals(3, abortedSignals.get())
    assertFalse(seg4Ran.get())
    assertTrue(events.isEmpty())
    assertEquals(Triple(4, true, false), completionFlags)
  }

  @Test fun `fail aborts remaining tasks and completes session as failed`() {
    val threeActive = CountDownLatch(3)
    val seg4Ran = AtomicBoolean(false)
    val abortedSignals = AtomicInteger(0)
    val completed = CountDownLatch(1)
    val events = Collections.synchronizedList(mutableListOf<String>())
    var completionFlags = Triple(0, false, false)

    lateinit var coordinator: LingSegmentCoordinator
    coordinator = LingSegmentCoordinator(
      executor = executor,
      onPartial = { events.add("P:$it") },
      onResult = { events.add("R:$it") },
      onComplete = { count, cancelled, failed ->
        completionFlags = Triple(count, cancelled, failed)
        completed.countDown()
      },
    )

    for (seg in 1..4) {
      coordinator.submit(seg) { handle ->
        if (seg == 4) {
          seg4Ran.set(true)
          return@submit "seg-4"
        }
        val gate = CountDownLatch(1)
        handle.attachCancel {
          abortedSignals.incrementAndGet()
          gate.countDown()
        }
        threeActive.countDown()
        if (seg == 2) {
          threeActive.await(5, TimeUnit.SECONDS)
          coordinator.fail()
        } else {
          gate.await(5, TimeUnit.SECONDS)
        }
        null
      }
    }

    assertTrue(threeActive.await(5, TimeUnit.SECONDS))
    coordinator.markRecordingFinished()
    assertTrue(completed.await(5, TimeUnit.SECONDS))
    assertEquals(3, abortedSignals.get())
    assertFalse(seg4Ran.get())
    assertTrue(events.isEmpty())
    assertEquals(Triple(4, false, true), completionFlags)
  }
}
