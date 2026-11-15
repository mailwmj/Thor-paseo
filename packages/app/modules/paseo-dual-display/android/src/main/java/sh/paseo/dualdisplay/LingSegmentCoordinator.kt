package sh.paseo.dualdisplay

import java.util.concurrent.ExecutorService
import java.util.concurrent.Future
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.atomic.AtomicBoolean

internal interface LingSegmentHandle {
  val isAborted: Boolean
  fun emitPartial(text: String)
  fun attachCancel(canceller: () -> Unit)
  fun detachCancel()
}

/**
 * Coordinates concurrent segment transcription requests for one recording session while delivering
 * `partial`, `result`, and session completion strictly in cut order.
 *
 * Pure Kotlin (no `android.*` calls) so JVM JUnit tests can cover concurrency, out-of-order
 * buffering, and cancellation directly.
 */
internal class LingSegmentCoordinator(
  private val executor: ExecutorService,
  private val onPartial: (String) -> Unit,
  private val onResult: (String) -> Unit,
  private val onComplete: (segmentCount: Int, cancelled: Boolean, failed: Boolean) -> Unit,
) {
  private class Slot(
    val segmentIndex: Int,
  ) {
    val claimed = AtomicBoolean(false)
    var future: Future<*>? = null
    var canceller: (() -> Unit)? = null
    var latestPartial: String? = null
    var lastEmittedPartial: String? = null
    var finalText: String? = null
    var finished: Boolean = false
  }

  private val lock = Any()
  private val slots = ArrayList<Slot>()
  private val emitQueue = ArrayDeque<() -> Unit>()
  private var emitting = false
  private var head = 0
  private var pending = 0
  private var recordingFinished = false
  private var cancelled = false
  private var failed = false
  private var completed = false

  val isAborted: Boolean
    get() = synchronized(lock) { cancelled || failed }

  fun submit(
    segmentIndex: Int,
    task: (LingSegmentHandle) -> String?,
  ): Boolean {
    val slot: Slot
    synchronized(lock) {
      if (cancelled || failed || recordingFinished) return false
      slot = Slot(segmentIndex)
      slots.add(slot)
      pending += 1
      val handle = object : LingSegmentHandle {
        override val isAborted: Boolean
          get() = synchronized(lock) { cancelled || failed }

        override fun emitPartial(text: String) {
          handlePartial(slot, text)
        }

        override fun attachCancel(canceller: () -> Unit) {
          attachCanceller(slot, canceller)
        }

        override fun detachCancel() {
          synchronized(lock) { slot.canceller = null }
        }
      }
      try {
        slot.future = executor.submit {
          if (!slot.claimed.compareAndSet(false, true)) return@submit
          var result: String? = null
          try {
            if (!isAborted) {
              result = task(handle)
            }
          } finally {
            synchronized(lock) { slot.canceller = null }
            Thread.interrupted()
            finishSlot(slot, result)
          }
        }
      } catch (_: RejectedExecutionException) {
        slots.remove(slot)
        pending = maxOf(0, pending - 1)
        return false
      }
    }
    return true
  }

  fun markRecordingFinished() {
    val shouldDrain: Boolean
    synchronized(lock) {
      recordingFinished = true
      shouldDrain = enqueueCompleteIfReadyLocked()
    }
    if (shouldDrain) drainEmitQueue()
  }

  fun cancel() {
    abortAll(markCancelled = true, markFailed = false)
  }

  fun fail() {
    abortAll(markCancelled = false, markFailed = true)
  }

  private fun attachCanceller(slot: Slot, canceller: () -> Unit) {
    val abortedNow = synchronized(lock) {
      if (cancelled || failed) {
        true
      } else {
        slot.canceller = canceller
        false
      }
    }
    if (abortedNow) {
      try {
        canceller()
      } catch (_: Exception) {
      }
    }
  }

  private fun handlePartial(slot: Slot, text: String) {
    if (text.isBlank()) return
    val shouldDrain: Boolean
    synchronized(lock) {
      if (cancelled || failed || slot.finished) return
      slot.latestPartial = text
      shouldDrain =
        if (head < slots.size && slots[head] === slot && text != slot.lastEmittedPartial) {
          slot.lastEmittedPartial = text
          enqueueLocked { onPartial(text) }
        } else {
          false
        }
    }
    if (shouldDrain) drainEmitQueue()
  }

  private fun finishSlot(slot: Slot, rawResult: String?) {
    val shouldDrain: Boolean
    synchronized(lock) {
      if (slot.finished) return
      slot.finished = true
      pending = maxOf(0, pending - 1)
      var queued = false
      if (!cancelled && !failed) {
        slot.finalText = rawResult?.takeIf { it.isNotBlank() }
        queued = enqueueReadyLocked()
      }
      val completedNow = enqueueCompleteIfReadyLocked()
      shouldDrain = queued || completedNow
    }
    if (shouldDrain) drainEmitQueue()
  }

  private fun enqueueReadyLocked(): Boolean {
    var queued = false
    while (head < slots.size && slots[head].finished) {
      val done = slots[head]
      head += 1
      done.finalText?.let { text ->
        if (enqueueLocked { onResult(text) }) queued = true
      }
    }
    if (head < slots.size) {
      val activeHead = slots[head]
      val cached = activeHead.latestPartial
      if (!cached.isNullOrBlank() && cached != activeHead.lastEmittedPartial) {
        activeHead.lastEmittedPartial = cached
        if (enqueueLocked { onPartial(cached) }) queued = true
      }
    }
    return queued
  }

  private fun enqueueCompleteIfReadyLocked(): Boolean {
    if (completed || !recordingFinished || pending != 0) return false
    completed = true
    val count = slots.size
    val wasCancelled = cancelled
    val wasFailed = failed
    return enqueueLocked { onComplete(count, wasCancelled, wasFailed) }
  }

  private fun enqueueLocked(event: () -> Unit): Boolean {
    emitQueue.addLast(event)
    if (emitting) return false
    emitting = true
    return true
  }

  private fun drainEmitQueue() {
    while (true) {
      val next = synchronized(lock) {
        if (emitQueue.isEmpty()) {
          emitting = false
          return
        }
        emitQueue.removeFirst()
      }
      next()
    }
  }

  private fun abortAll(markCancelled: Boolean, markFailed: Boolean) {
    val futures: List<Future<*>>
    val cancellers: List<() -> Unit>
    val unstarted: List<Slot>
    synchronized(lock) {
      if (markCancelled) {
        if (cancelled) return
        cancelled = true
      }
      if (markFailed) {
        if (cancelled || failed) return
        failed = true
      }
      futures = slots.mapNotNull { it.future }
      cancellers = slots.mapNotNull { slot ->
        val fn = slot.canceller
        slot.canceller = null
        fn
      }
      unstarted = slots.filter { !it.finished && it.claimed.compareAndSet(false, true) }
    }
    futures.forEach { it.cancel(true) }
    cancellers.forEach { canceller ->
      try {
        canceller()
      } catch (_: Exception) {
      }
    }
    unstarted.forEach { finishSlot(it, null) }
  }
}
