package sh.paseo.dualdisplay

import android.view.KeyEvent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class GamepadHatTest {
  @Test
  fun `each hat position is the dpad key it names`() {
    assertEquals(KeyEvent.KEYCODE_DPAD_UP, GamepadHat.keyFor(0f, -1f))
    assertEquals(KeyEvent.KEYCODE_DPAD_DOWN, GamepadHat.keyFor(0f, 1f))
    assertEquals(KeyEvent.KEYCODE_DPAD_LEFT, GamepadHat.keyFor(-1f, 0f))
    assertEquals(KeyEvent.KEYCODE_DPAD_RIGHT, GamepadHat.keyFor(1f, 0f))
  }

  @Test
  fun `a centred hat is no direction`() {
    assertNull(GamepadHat.keyFor(0f, 0f))
    assertNull(GamepadHat.keyFor(0.04f, -0.02f))
  }

  @Test
  fun `a diagonal push is one step, on the axis that moved further`() {
    assertEquals(KeyEvent.KEYCODE_DPAD_RIGHT, GamepadHat.keyFor(1f, -0.9f))
    assertEquals(KeyEvent.KEYCODE_DPAD_UP, GamepadHat.keyFor(0.4f, -1f))
  }

  @Test
  fun `holding a direction is one press and one release`() {
    val presses = mutableListOf<String>()
    val hat = GamepadHatPresses(
      emit = { keyCode, action, window, _, _ -> presses.add(describe(keyCode, action, window)) },
      post = { _, _ -> },
      cancel = { },
    )

    // A held cross repeats the same reading on every frame; only the edges are presses.
    repeat(3) { hat.onReading("bottom", 1f, 0f, DEVICE_ID, SOURCE) }
    hat.onReading("bottom", 0f, 0f, DEVICE_ID, SOURCE)

    assertEquals(
      listOf(
        describe(KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.ACTION_DOWN, "bottom"),
        describe(KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.ACTION_UP, "bottom"),
      ),
      presses,
    )
  }

  @Test
  fun `turning the cross releases the old direction before pressing the new one`() {
    val presses = mutableListOf<String>()
    val hat = GamepadHatPresses(
      emit = { keyCode, action, _, _, _ -> presses.add(describe(keyCode, action)) },
      post = { _, _ -> },
      cancel = { },
    )

    hat.onReading("bottom", -1f, 0f, DEVICE_ID, SOURCE)
    hat.onReading("bottom", 0f, 1f, DEVICE_ID, SOURCE)

    assertEquals(
      listOf(
        describe(KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.ACTION_DOWN),
        describe(KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.ACTION_UP),
        describe(KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.ACTION_DOWN),
      ),
      presses,
    )
  }

  @Test
  fun `a released window lets go of the direction it was holding`() {
    val presses = mutableListOf<String>()
    val hat = GamepadHatPresses(
      emit = { keyCode, action, window, _, _ -> presses.add(describe(keyCode, action, window)) },
      post = { _, _ -> },
      cancel = { },
    )

    hat.onReading("bottom", 0f, -1f, DEVICE_ID, SOURCE)
    hat.onReleased("bottom")

    assertEquals(
      listOf(
        describe(KeyEvent.KEYCODE_DPAD_UP, KeyEvent.ACTION_DOWN, "bottom"),
        describe(KeyEvent.KEYCODE_DPAD_UP, KeyEvent.ACTION_UP, "bottom"),
      ),
      presses,
    )
  }

  @Test
  fun `releasing a window that held nothing emits nothing`() {
    val presses = mutableListOf<String>()
    val hat = GamepadHatPresses(
      emit = { keyCode, action, window, _, _ -> presses.add(describe(keyCode, action, window)) },
      post = { _, _ -> },
      cancel = { },
    )

    hat.onReading("top", 1f, 0f, DEVICE_ID, SOURCE)
    hat.onReleased("bottom")

    assertEquals(listOf(describe(KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.ACTION_DOWN, "top")), presses)
  }

  @Test
  fun `turning the cross releases the direction where it was pressed`() {
    val presses = mutableListOf<String>()
    val hat = GamepadHatPresses(
      emit = { keyCode, action, window, _, _ -> presses.add(describe(keyCode, action, window)) },
      post = { _, _ -> },
      cancel = { },
    )

    // The top screen reported the direction being held; the focus moved, so the bottom screen is
    // the one that reports the turn. The release belongs to the screen that was pressed, because
    // that is where the press went down.
    hat.onReading("top", 1f, 0f, DEVICE_ID, SOURCE)
    hat.onReading("bottom", 0f, 1f, DEVICE_ID, SOURCE)

    assertEquals(
      listOf(
        describe(KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.ACTION_DOWN, "top"),
        describe(KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.ACTION_UP, "top"),
        describe(KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.ACTION_DOWN, "bottom"),
      ),
      presses,
    )
  }

  @Test
  fun `the same direction from the other window moves the hold to that window`() {
    val presses = mutableListOf<String>()
    val hat = GamepadHatPresses(
      emit = { keyCode, action, window, _, _ -> presses.add(describe(keyCode, action, window)) },
      post = { _, _ -> },
      cancel = { },
    )

    // One physical hold, read first by the top screen and then by the bottom one after the focus
    // moved. It is still one press, but the screen that reports it now is where it ends.
    hat.onReading("top", 1f, 0f, DEVICE_ID, SOURCE)
    hat.onReading("bottom", 1f, 0f, DEVICE_ID, SOURCE)
    hat.onReading("bottom", 0f, 0f, DEVICE_ID, SOURCE)

    assertEquals(
      listOf(
        describe(KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.ACTION_DOWN, "top"),
        describe(KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.ACTION_UP, "bottom"),
      ),
      presses,
    )
  }

  @Test
  fun `silence does not end a held direction, the release of its window does`() {
    // The pad sends a hat reading only when the hat moves (thor-results/P2-30/keys-before.txt:
    // one `EV_ABS ABS_HAT0Y` per press), so "no reading for a while" cannot mean "let go": a
    // watchdog on silence would cut a legitimate hold. The press ends when the screen that was
    // holding it releases it — losing focus, pausing, or an unmount (P2-30 review).
    val presses = mutableListOf<String>()
    val scheduler = FakeScheduler()
    val hat = GamepadHatPresses(
      emit = { keyCode, action, window, _, _ -> presses.add(describe(keyCode, action, window)) },
      post = scheduler::post,
      cancel = scheduler::cancel,
    )

    hat.onReading("bottom", 0f, -1f, DEVICE_ID, SOURCE)
    scheduler.runPending()
    scheduler.runPending()
    // Three presses and no silence of its own: only the release below ends it.
    assertEquals(List(3) { describe(KeyEvent.KEYCODE_DPAD_UP, KeyEvent.ACTION_DOWN, "bottom") }, presses)

    hat.onReleased()
    assertNull(scheduler.pending)
    assertEquals(describe(KeyEvent.KEYCODE_DPAD_UP, KeyEvent.ACTION_UP, "bottom"), presses.last())
    assertEquals(4, presses.size)
  }

  @Test
  fun `a pause releases the direction whichever screen was holding it`() {
    val presses = mutableListOf<String>()
    val hat = GamepadHatPresses(
      emit = { keyCode, action, window, _, _ -> presses.add(describe(keyCode, action, window)) },
      post = { _, _ -> },
      cancel = { },
    )

    hat.onReading("top", 0f, -1f, DEVICE_ID, SOURCE)
    // The app went to the background: nothing will report this direction again, on either screen.
    hat.onReleased()
    hat.onReleased()

    assertEquals(
      listOf(
        describe(KeyEvent.KEYCODE_DPAD_UP, KeyEvent.ACTION_DOWN, "top"),
        describe(KeyEvent.KEYCODE_DPAD_UP, KeyEvent.ACTION_UP, "top"),
      ),
      presses,
    )
  }

  @Test
  fun `a window that loses focus releases the direction it was holding`() {
    val released = mutableListOf<String>()
    val hold = HoldReleasePolicy { window -> released.add(window) }

    hold.onWindowFocusChanged("bottom", hasFocus = false)
    // Gaining the focus has nothing to end.
    hold.onWindowFocusChanged("bottom", hasFocus = true)
    hold.onWindowFocusChanged("top", hasFocus = false)

    assertEquals(listOf("bottom", "top"), released)
  }

  /**
   * The emitted press as one string. Raw numbers rather than [GamepadKeys.keyName]: that goes
   * through `KeyEvent.keyCodeToString`, which the unit-test android.jar leaves unimplemented.
   */
  private fun describe(keyCode: Int, action: Int, window: String? = null): String {
    val direction = when (keyCode) {
      KeyEvent.KEYCODE_DPAD_UP -> "up"
      KeyEvent.KEYCODE_DPAD_DOWN -> "down"
      KeyEvent.KEYCODE_DPAD_LEFT -> "left"
      KeyEvent.KEYCODE_DPAD_RIGHT -> "right"
      else -> "other"
    }
    val edge = if (action == KeyEvent.ACTION_DOWN) "down" else "up"
    return if (window == null) "$direction:$edge" else "$direction:$edge:$window"
  }

  @Test
  fun `a held direction repeats like a held arrow key`() {
    val presses = mutableListOf<String>()
    val scheduler = FakeScheduler()
    val hat = GamepadHatPresses(
      emit = { keyCode, action, _, _, _ -> presses.add(describe(keyCode, action)) },
      post = scheduler::post,
      cancel = scheduler::cancel,
    )

    hat.onReading("bottom", 0f, 1f, DEVICE_ID, SOURCE)
    assertEquals(listOf(describe(KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.ACTION_DOWN)), presses)
    // The first repeat waits like a keyboard's repeat delay, then runs at the repeat interval.
    assertEquals(GamepadHatPresses.REPEAT_DELAY_MS, scheduler.pendingDelay)
    scheduler.runPending()
    assertEquals(GamepadHatPresses.REPEAT_MS, scheduler.pendingDelay)
    scheduler.runPending()
    assertEquals(3, presses.size)

    // Letting go stops the rhythm and ends the press.
    hat.onReading("bottom", 0f, 0f, DEVICE_ID, SOURCE)
    assertNull(scheduler.pending)
    assertEquals(describe(KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.ACTION_UP), presses.last())
    assertEquals(4, presses.size)
  }

  @Test
  fun `a device that reports a hat direction is remembered, so its dpad keys can be dropped`() {
    val hat = quietHat()
    assertFalse(hat.reportsHat(DEVICE_ID))

    hat.onReading("bottom", 1f, 0f, DEVICE_ID, SOURCE)

    assertTrue(hat.reportsHat(DEVICE_ID))
    // Another pad's d-pad is still its own: only the devices that reported a hat are on the list.
    assertFalse(hat.reportsHat(DEVICE_ID + 1))
  }

  @Test
  fun `a centred reading does not mark its device, whose cross may arrive as keys`() {
    val hat = quietHat()

    // P2-33a: being on the list is what swallows a device's d-pad key events, so it may only say
    // "this device has reported a direction". A pad whose descriptor carries hat axes but whose
    // cross arrives as key events reports nothing but 0 here, and marking it would leave its cross
    // swallowed for good.
    hat.onReading("bottom", 0f, 0f, DEVICE_ID, SOURCE)

    assertFalse(hat.reportsHat(DEVICE_ID))
  }

  @Test
  fun `a pause forgets which devices report a hat`() {
    val hat = quietHat()
    hat.onReading("bottom", -1f, 0f, DEVICE_ID, SOURCE)

    // The app left the foreground. Nothing that was held survives, and neither does what the app
    // had learned: the next press is judged again from its own readings.
    hat.onReleased()

    assertFalse(hat.reportsHat(DEVICE_ID))
  }

  @Test
  fun `a device that goes away is judged again when it comes back`() {
    val hat = quietHat()
    hat.onReading("bottom", 0f, 1f, DEVICE_ID, SOURCE)
    assertTrue(hat.reportsHat(DEVICE_ID))

    hat.onDeviceRemoved(DEVICE_ID)

    assertFalse(hat.reportsHat(DEVICE_ID))
  }

  @Test
  fun `a device that goes away lets go of the direction its hat was holding`() {
    val presses = mutableListOf<String>()
    val scheduler = FakeScheduler()
    val hat = GamepadHatPresses(
      emit = { keyCode, action, window, _, _ -> presses.add(describe(keyCode, action, window)) },
      post = scheduler::post,
      cancel = scheduler::cancel,
    )

    hat.onReading("bottom", 1f, 0f, DEVICE_ID, SOURCE)
    // The pad is unplugged while the cross is still pushed: no reading will end the press.
    hat.onDeviceRemoved(DEVICE_ID)

    assertEquals(
      listOf(
        describe(KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.ACTION_DOWN, "bottom"),
        describe(KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.ACTION_UP, "bottom"),
      ),
      presses,
    )
    assertNull(scheduler.pending)
  }

  /** A hat nobody listens to: these tests are about what it remembers, not what it emits. */
  private fun quietHat() = GamepadHatPresses(emit = { _, _, _, _, _ -> }, post = { _, _ -> }, cancel = { })

  /** The module posts repeats on its main handler; this drives the same rhythm by hand. */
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
    /** The pad's own id; the value never matters, only that it is not the virtual device's. */
    const val DEVICE_ID = 10
    /** `SOURCE_JOYSTICK`, what a hat reading arrives with. */
    const val SOURCE = 0x01000010
  }
}
