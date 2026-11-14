package sh.paseo.dualdisplay

import android.view.InputDevice
import android.view.MotionEvent
import kotlin.math.abs

/**
 * What a pad's two sticks are made of (P2-33).
 *
 * This pad puts the left stick on `ABS_X`/`ABS_Y` and the right one on `ABS_Z`/`ABS_RZ`
 * (`thor-results/P2-30/keys-before.txt`), and until P2-33 one vertical reading stood for "the
 * stick" — which is why a click of L3 scrolled the upper screen that the right stick was meant to
 * scroll. Each direction now names its own axis, and the two sticks are published separately.
 */
internal object GamepadStick {
  /** The values JS receives as `GamepadStickEvent.stick`. */
  const val STICK_LEFT = "left"
  const val STICK_RIGHT = "right"

  /** Below this an axis counts as centred; a resting stick reads a few hundredths of noise. */
  const val CENTRE_EPSILON = 0.05f

  private val LEFT_HORIZONTAL_AXES = intArrayOf(MotionEvent.AXIS_X)
  private val LEFT_VERTICAL_AXES = intArrayOf(MotionEvent.AXIS_Y)

  /**
   * The right stick's vertical axis, most specific first.
   *
   * `AXIS_RZ` is Android's standard right-vertical and the one this pad reports. `AXIS_Z` is the
   * vendor fallback P2-14 §5 names, for a pad with no `RZ` at all; `AXIS_Y` is the *left* stick's
   * vertical, so it only counts for a pad that has no right-stick axis whatsoever (P2-30).
   */
  private val RIGHT_VERTICAL_AXES =
    intArrayOf(MotionEvent.AXIS_RZ, MotionEvent.AXIS_Z, MotionEvent.AXIS_Y)

  private val RIGHT_HORIZONTAL_AXES = intArrayOf(MotionEvent.AXIS_Z)

  /**
   * The axes to read out of a device, one per direction, with the ones it does not have dropped.
   *
   * The right stick's horizontal axis is only `AXIS_Z` while `AXIS_RZ` is carrying its vertical: a
   * vendor that puts the vertical on `AXIS_Z` has no separate horizontal there, and reading it for
   * both directions would report one thumb movement twice.
   */
  fun axesFor(hasAxis: (Int) -> Boolean): StickAxes {
    val rightVertical = RIGHT_VERTICAL_AXES.firstOrNull(hasAxis)
    val rightHorizontal =
      if (rightVertical == MotionEvent.AXIS_RZ) RIGHT_HORIZONTAL_AXES.firstOrNull(hasAxis) else null
    return StickAxes(
      leftHorizontal = LEFT_HORIZONTAL_AXES.firstOrNull(hasAxis),
      leftVertical = LEFT_VERTICAL_AXES.firstOrNull(hasAxis),
      rightHorizontal = rightHorizontal,
      rightVertical = rightVertical,
    )
  }

  /**
   * One axis' reading: 0 inside the deadzone, clamped to `[-1, 1]` past it.
   *
   * A vendor whose axis runs the other way is negated before it gets here, so JS always reads
   * "pushed down" as +1 and "pushed right" as +1.
   */
  fun axisReading(value: Float): Float =
    if (abs(value) <= CENTRE_EPSILON) 0f else value.coerceIn(-1f, 1f)
}

/** Which axis carries which direction, for the device that reported it. */
internal data class StickAxes(
  val leftHorizontal: Int?,
  val leftVertical: Int?,
  val rightHorizontal: Int?,
  val rightVertical: Int?,
) {
  val hasLeft: Boolean get() = leftHorizontal != null || leftVertical != null
  val hasRight: Boolean get() = rightHorizontal != null || rightVertical != null
}

/** One stick's position after the deadzone: `x` is +right, `y` is +down. */
internal data class StickReading(val x: Float, val y: Float) {
  val isCentred: Boolean get() = x == 0f && y == 0f

  companion object {
    val CENTRED = StickReading(0f, 0f)
  }
}

/**
 * Axis sets per device (P2-33).
 *
 * A connected device's axes do not change, and asking the `InputDevice` for each of them on every
 * motion event is work at the pad's own rate. The cache goes away with the device it describes — one
 * entry when that device is removed, all of them when the app leaves the foreground — because a
 * reconnect can hand the same device id to a different pad.
 */
internal class GamepadStickAxes {
  private val byDeviceId = HashMap<Int, StickAxes>()

  fun forDevice(device: InputDevice): StickAxes =
    axesFor(device.id) { axis -> device.getMotionRange(axis) != null }

  /**
   * The cache itself, without the platform type in the way: the device id is all that identifies it,
   * and a test can hand in the pad's own axis set.
   */
  fun axesFor(deviceId: Int, hasAxis: (Int) -> Boolean): StickAxes =
    byDeviceId.getOrPut(deviceId) { GamepadStick.axesFor(hasAxis) }

  /** Forgets one device; another device's axes are still the ones it reported. */
  fun onDeviceRemoved(deviceId: Int) {
    byDeviceId.remove(deviceId)
  }

  fun clear() {
    byDeviceId.clear()
  }
}

/**
 * Both sticks, read from one motion event (P2-33).
 *
 * One reading per stick per event: a device that has no axis for a stick publishes nothing for it,
 * so a pad without a left stick cannot claim "the left stick is at rest" over the reading a second
 * pad is driving the upper screen with.
 */
internal class GamepadSticks(
  val left: GamepadStickRepeat,
  val right: GamepadStickRepeat,
  private val axes: GamepadStickAxes = GamepadStickAxes(),
) {
  /** `true` when this event carried a stick reading, which is what makes the event ours to swallow. */
  fun onMotion(window: String, event: MotionEvent): Boolean {
    val device = event.device ?: return false
    val set = axes.forDevice(device)
    if (set.hasLeft) {
      left.onReading(window, reading(event, set.leftHorizontal, set.leftVertical))
    }
    if (set.hasRight) {
      right.onReading(window, reading(event, set.rightHorizontal, set.rightVertical))
    }
    return set.hasLeft || set.hasRight
  }

  /**
   * `window` is no longer wrapped: both sticks are at rest as far as JS is concerned, because the
   * readings that would say otherwise will never arrive.
   */
  fun onReleased(window: String) {
    left.onReleased(window)
    right.onReleased(window)
  }

  /** Every screen at once: the app left the foreground, so no reading can end a held stick. */
  fun onReleased() {
    left.onReleased()
    right.onReleased()
    axes.clear()
  }

  /**
   * The pad is gone: both sticks are at rest as far as JS is concerned, because the readings that
   * would say otherwise never arrive again, and its cached axes go with it.
   */
  fun onDeviceRemoved(deviceId: Int) {
    left.onReleased()
    right.onReleased()
    axes.onDeviceRemoved(deviceId)
  }

  private fun reading(event: MotionEvent, xAxis: Int?, yAxis: Int?): StickReading {
    val x = if (xAxis == null) 0f else GamepadStick.axisReading(event.getAxisValue(xAxis))
    val y = if (yAxis == null) 0f else GamepadStick.axisReading(event.getAxisValue(yAxis))
    return StickReading(x, y)
  }
}

/**
 * Turns one stick's readings into the stream JS listens to (card P2-14 §5 item 4, split per stick
 * by P2-33).
 *
 * A pad only reports an axis while it moves, so a reading alone cannot tell a held stick from a
 * released one. Every reading is published at once, and while the stick is off centre the last
 * reading is repeated on a fixed rhythm — far shorter than the silence JS treats as a release — so
 * the scroll keeps running for as long as the thumb holds it, and the return to centre is published
 * as a centred reading the moment it arrives.
 */
internal class GamepadStickRepeat(
  private val stick: String,
  private val emit: (stick: String, x: Float, y: Float) -> Unit,
  private val post: (delayMs: Long, action: () -> Unit) -> Unit,
  private val cancel: (action: () -> Unit) -> Unit,
) {
  private var reading = StickReading.CENTRED
  private var repeating = false
  /** The window whose reading is being repeated; only releasing that window stops the rhythm. */
  private var source: String? = null
  private val tick: () -> Unit = { repeatLastReading() }

  private fun repeatLastReading() {
    if (!repeating) return
    emit(stick, reading.x, reading.y)
    post(REPEAT_MS, tick)
  }

  /** One reading from `window`, as the stick is right now. */
  fun onReading(window: String, next: StickReading) {
    reading = next
    source = window
    emit(stick, reading.x, reading.y)
    if (reading.isCentred) {
      stopRepeat()
      return
    }
    if (repeating) return
    repeating = true
    post(REPEAT_MS, tick)
  }

  /**
   * `window` is no longer wrapped. JS is told the stick is at rest instead of waiting out the
   * silence, and the rhythm stops with the window that was feeding it: the other window's readings,
   * if it is still wrapped, restart it on the next motion event.
   */
  fun onReleased(window: String) {
    if (source != window) return
    release()
  }

  /** Every screen at once: the app left the foreground, so nothing can end a held reading. */
  fun onReleased() = release()

  /** Ends the held reading, on the screen that reported it. */
  private fun release() {
    source = null
    stopRepeat()
    if (reading.isCentred) return
    reading = StickReading.CENTRED
    emit(stick, 0f, 0f)
  }

  private fun stopRepeat() {
    if (!repeating) return
    repeating = false
    cancel(tick)
  }

  internal companion object {
    /** How often a held reading is repeated; well under the silence JS treats as a release. */
    const val REPEAT_MS = 50L
  }
}
