package sh.paseo.dualdisplay

import android.view.KeyEvent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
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
