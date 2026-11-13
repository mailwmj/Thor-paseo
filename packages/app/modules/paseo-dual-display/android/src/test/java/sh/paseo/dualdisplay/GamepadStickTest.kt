package sh.paseo.dualdisplay

import android.view.MotionEvent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class GamepadStickTest {
  @Test
  fun `this pad's left stick is X and Y, its right one is Z and RZ`() {
    // `thor-results/P2-30/keys-before.txt`: ABS_X/ABS_Y on the left, ABS_Z/ABS_RZ on the right.
    assertEquals(
      StickAxes(
        leftHorizontal = MotionEvent.AXIS_X,
        leftVertical = MotionEvent.AXIS_Y,
        rightHorizontal = MotionEvent.AXIS_Z,
        rightVertical = MotionEvent.AXIS_RZ,
      ),
      GamepadStick.axesFor { it in ALL_AXES },
    )
  }

  @Test
  fun `a pad without the standard right axis falls through to the vendor one`() {
    val noRz = ALL_AXES - MotionEvent.AXIS_RZ

    val axes = GamepadStick.axesFor { it in noRz }

    // The Z axis is carrying the vertical direction there, so it cannot also carry the horizontal:
    // one thumb movement would be published twice.
    assertEquals(MotionEvent.AXIS_Z, axes.rightVertical)
    assertNull(axes.rightHorizontal)
  }

  @Test
  fun `a pad with no right-stick axis at all falls through to the left stick's own axis`() {
    // P2-30: AXIS_Y only counts for the right stick when the pad has neither RZ nor Z. Such a pad
    // reports one vertical axis, so both sticks read the same one — the fallback that only exists
    // for a vendor whose right stick has no axis of its own.
    val axes = GamepadStick.axesFor { it == MotionEvent.AXIS_Y }

    assertEquals(MotionEvent.AXIS_Y, axes.leftVertical)
    assertEquals(MotionEvent.AXIS_Y, axes.rightVertical)
    assertNull(axes.rightHorizontal)
  }

  @Test
  fun `a device with no sticks has no axes for either of them`() {
    val axes = GamepadStick.axesFor { false }

    assertFalse(axes.hasLeft)
    assertFalse(axes.hasRight)
  }

  @Test
  fun `a centred stick reads nothing on either axis`() {
    assertEquals(0f, GamepadStick.axisReading(0.03f))
    assertEquals(0f, GamepadStick.axisReading(-0.05f))
    // A reading past this is published as it is: the deadzone a thumb needs is JS's
    // (`keys/stick-deflection.ts`), because it also has to absorb the jitter an L3 click makes.
    assertEquals(-0.3f, GamepadStick.axisReading(-0.3f))
  }

  @Test
  fun `a reading past the deadzone keeps its sign and is clamped`() {
    assertEquals(0.6f, GamepadStick.axisReading(0.6f))
    assertEquals(-0.6f, GamepadStick.axisReading(-0.6f))
    assertEquals(1f, GamepadStick.axisReading(1.4f))
    assertEquals(-1f, GamepadStick.axisReading(-1.4f))
  }

  @Test
  fun `a device's axes are looked up once, not on every motion event`() {
    val axes = GamepadStickAxes()
    var lookups = 0

    repeat(3) {
      axes.axesFor(DEVICE_ID) { axis ->
        lookups += 1
        axis in ALL_AXES
      }
    }

    // Three asks, one set of answers: four axes asked about exactly once.
    assertEquals(ALL_AXES.size, lookups)
    assertEquals(MotionEvent.AXIS_RZ, axes.axesFor(DEVICE_ID) { false }.rightVertical)
  }

  @Test
  fun `a reconnect asks for the new pad's axes again`() {
    val axes = GamepadStickAxes()
    var lookups = 0
    val count = { axis: Int ->
      lookups += 1
      axis in ALL_AXES
    }

    axes.axesFor(DEVICE_ID, count)
    axes.clear()
    axes.axesFor(DEVICE_ID, count)

    assertEquals(ALL_AXES.size * 2, lookups)
  }

  @Test
  fun `a pad that goes away is asked for its axes again`() {
    val axes = GamepadStickAxes()
    var lookups = 0

    axes.axesFor(DEVICE_ID) { axis ->
      lookups += 1
      axis in ALL_AXES
    }
    // The id it left behind may describe another pad the next time it is used.
    axes.onDeviceRemoved(DEVICE_ID)
    axes.axesFor(DEVICE_ID) { axis ->
      lookups += 1
      axis in ALL_AXES
    }

    assertEquals(ALL_AXES.size * 2, lookups)
  }

  @Test
  fun `removing a device leaves another device's axes alone`() {
    val axes = GamepadStickAxes()
    var lookups = 0

    axes.axesFor(DEVICE_ID) { axis ->
      lookups += 1
      axis in ALL_AXES
    }
    axes.onDeviceRemoved(DEVICE_ID + 1)
    axes.axesFor(DEVICE_ID) { axis ->
      lookups += 1
      axis in ALL_AXES
    }

    assertEquals(ALL_AXES.size, lookups)
  }

  @Test
  fun `a reading is published at once, naming its stick, and repeated while held`() {
    val emissions = mutableListOf<String>()
    val scheduler = FakeScheduler()
    val repeat = leftRepeat(emissions, scheduler)

    repeat.onReading("top", StickReading(-0.75f, 0.25f))

    assertEquals(listOf("left:-0.75:0.25"), emissions)
    assertEquals(GamepadStickRepeat.REPEAT_MS, scheduler.pendingDelay)
    scheduler.runPending()
    scheduler.runPending()
    assertEquals(listOf("left:-0.75:0.25", "left:-0.75:0.25", "left:-0.75:0.25"), emissions)
    assertNotNull(scheduler.pending)
  }

  @Test
  fun `returning to centre publishes a centred reading and stops the rhythm`() {
    val emissions = mutableListOf<String>()
    val scheduler = FakeScheduler()
    val repeat = leftRepeat(emissions, scheduler)

    repeat.onReading("top", StickReading(0f, -0.4f))
    repeat.onReading("top", StickReading.CENTRED)

    assertEquals(listOf("left:0.0:-0.4", "left:0.0:0.0"), emissions)
    assertNull(scheduler.pending)
  }

  @Test
  fun `releasing the feeding window publishes a centred reading and stops the rhythm`() {
    val emissions = mutableListOf<String>()
    val scheduler = FakeScheduler()
    val repeat = leftRepeat(emissions, scheduler)

    repeat.onReading("bottom", StickReading(0.9f, 0f))
    repeat.onReleased("bottom")

    assertEquals(listOf("left:0.9:0.0", "left:0.0:0.0"), emissions)
    assertNull(scheduler.pending)
  }

  @Test
  fun `releasing another window leaves the held reading alone`() {
    val emissions = mutableListOf<String>()
    val scheduler = FakeScheduler()
    val repeat = leftRepeat(emissions, scheduler)

    repeat.onReading("bottom", StickReading(0.9f, 0f))
    repeat.onReleased("top")

    assertEquals(listOf("left:0.9:0.0"), emissions)
    assertNotNull(scheduler.pending)
  }

  @Test
  fun `leaving the foreground releases what both sticks were holding`() {
    val left = mutableListOf<String>()
    val right = mutableListOf<String>()
    val sticks = GamepadSticks(
      left = leftRepeat(left, FakeScheduler()),
      right = GamepadStickRepeat(
        stick = GamepadStick.STICK_RIGHT,
        emit = { stick, x, y -> right.add("$stick:$x:$y") },
        post = { _, _ -> },
        cancel = { },
      ),
    )

    sticks.left.onReading("bottom", StickReading(1f, 0f))
    sticks.right.onReading("bottom", StickReading(0f, 1f))
    sticks.onReleased()

    assertEquals(listOf("left:1.0:0.0", "left:0.0:0.0"), left)
    assertEquals(listOf("right:0.0:1.0", "right:0.0:0.0"), right)
  }

  @Test
  fun `a window that never fed the stick has nothing to release`() {
    val emissions = mutableListOf<String>()
    val repeat = leftRepeat(emissions, FakeScheduler())

    repeat.onReleased("bottom")

    assertEquals(emptyList<String>(), emissions)
  }

  @Test
  fun `the pad going away releases both sticks' repeats`() {
    val left = mutableListOf<String>()
    val right = mutableListOf<String>()
    val leftScheduler = FakeScheduler()
    val sticks = GamepadSticks(
      left = leftRepeat(left, leftScheduler),
      right = GamepadStickRepeat(
        stick = GamepadStick.STICK_RIGHT,
        emit = { stick, x, y -> right.add("$stick:$x:$y") },
        post = { _, _ -> },
        cancel = { },
      ),
    )

    // The pad is unplugged mid-press: the readings that would end either stick never arrive again.
    sticks.left.onReading("bottom", StickReading(1f, 0f))
    sticks.right.onReading("bottom", StickReading(0f, -1f))
    sticks.onDeviceRemoved(DEVICE_ID)

    assertEquals(listOf("left:1.0:0.0", "left:0.0:0.0"), left)
    assertEquals(listOf("right:0.0:-1.0", "right:0.0:0.0"), right)
    assertNull(leftScheduler.pending)
  }

  private fun leftRepeat(emissions: MutableList<String>, scheduler: FakeScheduler) =
    GamepadStickRepeat(
      stick = GamepadStick.STICK_LEFT,
      emit = { stick, x, y -> emissions.add("$stick:$x:$y") },
      post = scheduler::post,
      cancel = scheduler::cancel,
    )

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

  private companion object {
    const val DEVICE_ID = 10

    /** Every stick axis this pad has, in the order the axis table asks about them. */
    val ALL_AXES = setOf(
      MotionEvent.AXIS_X,
      MotionEvent.AXIS_Y,
      MotionEvent.AXIS_Z,
      MotionEvent.AXIS_RZ,
    )
  }
}
