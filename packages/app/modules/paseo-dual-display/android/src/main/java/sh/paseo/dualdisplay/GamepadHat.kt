package sh.paseo.dualdisplay

import android.view.KeyEvent
import kotlin.math.abs

/**
 * The cross when the pad reports it as hat axes (P2-30).
 *
 * The Thor pad's d-pad is `ABS_HAT0X`/`ABS_HAT0Y` in its key layout, which Android turns into
 * motion events carrying `AXIS_HAT_X`/`AXIS_HAT_Y` — never into key events. So the cross that the
 * key table waits for never exists unless it is turned back into four presses here; before this,
 * every d-pad press on the device reached nothing and the pad's main input was dead.
 */
internal object GamepadHat {
  /** Past this an axis position is a direction. A hat reports -1, 0 or 1. */
  const val PRESS_THRESHOLD = 0.5f

  /**
   * The dpad key one hat reading means, or null while the cross is at rest.
   *
   * A diagonal push resolves to the axis that moved further, so one thumb position is one step:
   * on a free lower screen ← → switch tabs while ↑ ↓ move the cursor, and doing both at once from
   * one press would be two actions from one press.
   */
  fun keyFor(x: Float, y: Float): Int? {
    if (abs(x) <= PRESS_THRESHOLD && abs(y) <= PRESS_THRESHOLD) return null
    return if (abs(x) > abs(y)) {
      if (x < 0) KeyEvent.KEYCODE_DPAD_LEFT else KeyEvent.KEYCODE_DPAD_RIGHT
    } else {
      if (y < 0) KeyEvent.KEYCODE_DPAD_UP else KeyEvent.KEYCODE_DPAD_DOWN
    }
  }
}

/**
 * Turns hat readings into presses (P2-30).
 *
 * A hat is an axis, so it is read on every motion event and says nothing while held. JS acts on a
 * key's DOWN, so the state here is the edge: one DOWN when the cross enters a direction and one UP
 * when it leaves. Without the edge every frame of a held direction would be another step.
 *
 * A held direction then repeats, the way a keyboard's arrow does: one step per press made moving
 * through a list of rows feel broken on the device. Each repeat is a fresh DOWN, which is exactly
 * what a new press looks like to the key table.
 *
 * Both windows share this state for the same reason the stick rhythm is shared: only the focused
 * window receives motion events, so a second state would only duplicate it.
 *
 * P2-33 also remembers which devices report the cross as axes: a pad that does both would otherwise
 * send every direction twice, once as a hat reading and once as a `KEYCODE_DPAD_*` key event. What is
 * remembered is that a device's hat reported a *direction* (see `reportsHat`), and it is forgotten
 * when the app leaves the foreground (P2-33a) or the device goes away.
 */
internal class GamepadHatPresses(
  private val emit: (keyCode: Int, action: Int, window: String, deviceId: Int, source: Int) -> Unit,
  private val post: (delayMs: Long, action: () -> Unit) -> Unit,
  private val cancel: (action: () -> Unit) -> Unit,
) {
  private var pressed: Int? = null
  /** The window whose reading is being held, with the device that reported it. */
  private var heldBy: String? = null
  private var deviceId = 0
  private var eventSource = 0
  private var repeating = false
  /**
   * Devices whose hat has reported a direction; their d-pad key events are the same press twice.
   *
   * A centred reading does not count. A pad whose descriptor carries hat axes but whose cross arrives
   * as key events reads 0 on those axes forever, and swallowing its keys would leave its cross dead.
   */
  private val hatDevices = mutableSetOf<Int>()
  private val tick: () -> Unit = { repeatLastPress() }

  /**
   * Whether this device's cross has already reached JS as a hat direction, so its d-pad key events
   * for the same press must neither be emitted nor handed on.
   */
  fun reportsHat(deviceId: Int): Boolean = deviceId in hatDevices

  private fun repeatLastPress() {
    if (!repeating) return
    val held = pressed ?: return
    val window = heldBy ?: return
    emit(held, KeyEvent.ACTION_DOWN, window, deviceId, eventSource)
    post(REPEAT_MS, tick)
  }

  private fun stopRepeat() {
    if (!repeating) return
    repeating = false
    cancel(tick)
  }

  /** One motion event's hat position, from `window`. */
  fun onReading(window: String, x: Float, y: Float, deviceId: Int, source: Int) {
    val next = GamepadHat.keyFor(x, y)
    if (next != null) hatDevices.add(deviceId)
    if (next == pressed) {
      if (next == null) return
      // The same direction, still held. Nothing is pressed again, but the hold belongs to the window
      // that is reporting it now: after the focus moved, that is where its release comes from.
      heldBy = window
      this.deviceId = deviceId
      eventSource = source
      return
    }
    stopRepeat()
    // The release goes to the screen the press went down on, not to whichever screen happened to
    // report the turn (P2-30 review).
    if (pressed != null) release()
    pressed = next
    if (next == null) return
    heldBy = window
    this.deviceId = deviceId
    eventSource = source
    emit(next, KeyEvent.ACTION_DOWN, window, deviceId, source)
    repeating = true
    post(REPEAT_DELAY_MS, tick)
  }

  /**
   * `window` is no longer wrapped. The direction is released here rather than left held, because
   * the readings that would clear it never arrive again.
   */
  fun onReleased(window: String) {
    if (heldBy != window) return
    release()
  }

  /**
   * Every screen at once: the app left the foreground, so no reading can end the press any more.
   * Releasing only the focused window would leave a press repeating into a surface nobody shows.
   *
   * Which devices reported a direction goes with it, as the stick's axis cache does (P2-33a): a pause
   * is long enough for the pad to have been swapped, and the id it left behind then describes another
   * device whose d-pad keys would be swallowed for nothing.
   */
  fun onReleased() {
    hatDevices.clear()
    release()
  }

  /**
   * The pad is gone: the direction it was holding ends here, because nothing will report the reading
   * that would end it, and its id is forgotten for the same reason a pause forgets it.
   */
  fun onDeviceRemoved(deviceId: Int) {
    hatDevices.remove(deviceId)
    release()
  }

  /** Ends whatever direction is held, on the screen that reported it. */
  private fun release() {
    val held = pressed ?: return
    val window = heldBy ?: return
    stopRepeat()
    pressed = null
    heldBy = null
    emit(held, KeyEvent.ACTION_UP, window, deviceId, eventSource)
  }

  internal companion object {
    /** How long a direction is held before it starts repeating, like a keyboard's first delay. */
    const val REPEAT_DELAY_MS = 400L
    /** How often a held direction steps after that. */
    const val REPEAT_MS = 120L
  }
}

/**
 * What a window's own state means for whatever it was holding (P2-30 review, blocker; both sticks
 * from P2-33).
 *
 * A hat reading arrives only when the hat moves, and a stick reading only while it moves, so a
 * window that has lost focus never reports the one that would end the press. Extracted from the
 * window callback the way `RoutedKeyGate` is, so the rule can be tested without a real `Window`.
 */
internal class HoldReleasePolicy(private val release: (String) -> Unit) {
  fun onWindowFocusChanged(screen: String, hasFocus: Boolean) {
    if (!hasFocus) release(screen)
  }
}
