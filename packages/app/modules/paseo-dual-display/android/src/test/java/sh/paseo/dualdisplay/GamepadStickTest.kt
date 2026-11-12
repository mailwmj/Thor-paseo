package sh.paseo.dualdisplay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class GamepadStickTest {
  @Test
  fun `the right stick's own axis wins over the horizontal one beside it`() {
    // A diagonal push moves both axes; the vertical reading must not be the horizontal one.
    assertEquals(0.6f, GamepadStick.verticalReading(floatArrayOf(0.6f, 0.9f, 0f)))
  }

  @Test
  fun `a device without the standard axis falls through to the vendor axis`() {
    assertEquals(0.5f, GamepadStick.verticalReading(floatArrayOf(0f, 0.5f, 0f)))
    assertEquals(-0.5f, GamepadStick.verticalReading(floatArrayOf(0.01f, 0.02f, -0.5f)))
  }

  @Test
  fun `a resting stick reads nothing`() {
    assertEquals(0f, GamepadStick.verticalReading(floatArrayOf(0.03f, -0.04f, 0.01f)))
    assertEquals(0f, GamepadStick.verticalReading(floatArrayOf()))
  }

  @Test
  fun `a reading past full deflection is clamped`() {
    assertEquals(1f, GamepadStick.verticalReading(floatArrayOf(1.4f)))
    assertEquals(-1f, GamepadStick.verticalReading(floatArrayOf(-1.4f)))
  }

  @Test
  fun `a pad with a right stick never reads the left stick's axis`() {
    // P2-30: the Thor pad has RZ and Z, and a left-stick push or an L3 click scrolled the upper
    // screen through the AXIS_Y fallback.
    assertEquals(
      listOf(android.view.MotionEvent.AXIS_RZ, android.view.MotionEvent.AXIS_Z),
      GamepadStick.axesFor { it != android.view.MotionEvent.AXIS_Y },
    )
  }

  @Test
  fun `a pad without a right-stick axis still falls through to the vendor axis`() {
    assertEquals(
      listOf(android.view.MotionEvent.AXIS_Y),
      GamepadStick.axesFor { it == android.view.MotionEvent.AXIS_Y },
    )
  }

  @Test
  fun `a reading is published at once and repeated while held`() {
    val emissions = mutableListOf<Float>()
    val scheduler = FakeScheduler()
    val repeat = GamepadStickRepeat({ value -> emissions.add(value) }, scheduler::post, scheduler::cancel)

    repeat.onReading("top", 0.75f)

    assertEquals(listOf(0.75f), emissions)
    assertEquals(GamepadStickRepeat.REPEAT_MS, scheduler.pendingDelay)
    scheduler.runPending()
    scheduler.runPending()
    assertEquals(listOf(0.75f, 0.75f, 0.75f), emissions)
    assertNotNull(scheduler.pending)
  }

  @Test
  fun `returning to centre publishes zero and stops the rhythm`() {
    val emissions = mutableListOf<Float>()
    val scheduler = FakeScheduler()
    val repeat = GamepadStickRepeat({ value -> emissions.add(value) }, scheduler::post, scheduler::cancel)

    repeat.onReading("top", -0.4f)
    repeat.onReading("top", 0f)

    assertEquals(listOf(-0.4f, 0f), emissions)
    assertNull(scheduler.pending)
  }

  @Test
  fun `releasing the feeding window publishes zero and stops the rhythm`() {
    val emissions = mutableListOf<Float>()
    val scheduler = FakeScheduler()
    val repeat = GamepadStickRepeat({ value -> emissions.add(value) }, scheduler::post, scheduler::cancel)

    repeat.onReading("bottom", 0.9f)
    repeat.onReleased("bottom")

    assertEquals(listOf(0.9f, 0f), emissions)
    assertNull(scheduler.pending)
  }

  @Test
  fun `releasing another window leaves the held reading alone`() {
    val emissions = mutableListOf<Float>()
    val scheduler = FakeScheduler()
    val repeat = GamepadStickRepeat({ value -> emissions.add(value) }, scheduler::post, scheduler::cancel)

    repeat.onReading("bottom", 0.9f)
    repeat.onReleased("top")

    assertEquals(listOf(0.9f), emissions)
    assertNotNull(scheduler.pending)
  }

  @Test
  fun `a window that never fed the stick has nothing to release`() {
    val emissions = mutableListOf<Float>()
    val scheduler = FakeScheduler()
    val repeat = GamepadStickRepeat({ value -> emissions.add(value) }, scheduler::post, scheduler::cancel)

    repeat.onReleased("bottom")

    assertEquals(emptyList<Float>(), emissions)
  }

  /** The module posts the repeat on its main handler; the test drives the same rhythm by hand. */
  private class FakeScheduler {
    var pending: (() -> Unit)? = null
      private set
    var pendingDelay = 0L
      private set

    fun post(delayMs: Long, action: () -> Unit) {
      pending = action
      pendingDelay = delayMs
    }

    fun cancel(action: () -> Unit) {
      if (pending === action) pending = null
    }

    fun runPending() {
      val action = pending ?: throw AssertionError("nothing scheduled")
      pending = null
      action()
    }
  }
}
