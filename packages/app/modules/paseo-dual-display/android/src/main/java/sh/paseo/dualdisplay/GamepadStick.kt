package sh.paseo.dualdisplay

import android.view.MotionEvent
import kotlin.math.abs

/**
 * The right stick's vertical reading (card P2-14 §5).
 *
 * Which axis carries it is a vendor decision, so the reading is taken from the first candidate the
 * device actually has that is off centre. The value handed to JS keeps Android's sign convention:
 * `+1` is the stick pushed down, towards the user, the same direction the content scrolls.
 */
internal object GamepadStick {
  /**
   * Axes a pad can report the right stick's vertical movement on, most specific first.
   *
   * Android's standard mapping puts the right stick's vertical axis on `AXIS_RZ` (the left stick is
   * `AXIS_X`/`AXIS_Y`, and the right stick's horizontal is `AXIS_Z`); the other two are the vendor
   * mappings P2-14 §5 names. Order matters: a diagonal push moves the horizontal axis too, and the
   * vertical one has to win.
   */
  val VERTICAL_AXES = intArrayOf(MotionEvent.AXIS_RZ, MotionEvent.AXIS_Z, MotionEvent.AXIS_Y)

  /**
   * The axes to read out of a device, in [VERTICAL_AXES] order with the ones it does not have
   * removed (P2-30).
   *
   * `AXIS_Y` is the left stick's vertical axis, so it only counts for a vendor whose pad has
   * neither right-stick candidate: with the fallback in place, clicking L3 or pushing the left
   * stick scrolled the upper screen.
   */
  fun axesFor(hasAxis: (Int) -> Boolean): List<Int> {
    val present = VERTICAL_AXES.filter(hasAxis)
    val hasRightStickAxis = present.any { it == MotionEvent.AXIS_RZ || it == MotionEvent.AXIS_Z }
    return if (hasRightStickAxis) present.filter { it != MotionEvent.AXIS_Y } else present
  }

  /** Below this an axis counts as centred; a resting stick reads a few hundredths of noise. */
  const val CENTRE_EPSILON = 0.05f

  /**
   * The vertical reading out of one value per axis in [VERTICAL_AXES] (axes the device does not have
   * already removed): the first one past the centre deadzone, clamped to `[-1, 1]`, or 0 at rest.
   *
   * A vendor whose axis runs the other way is negated here rather than in JS, so the sign JS reads
   * always means "pushed towards the user".
   */
  fun verticalReading(values: FloatArray): Float {
    for (value in values) {
      if (abs(value) > CENTRE_EPSILON) return value.coerceIn(-1f, 1f)
    }
    return 0f
  }
}

/**
 * Turns stick readings into the stream JS listens to (card P2-14 §5 item 4).
 *
 * A pad only reports an axis while it moves, so a reading alone cannot tell a held stick from a
 * released one. Every reading is published at once, and while the stick is off centre the last
 * reading is repeated on a fixed rhythm — far shorter than the silence JS treats as a release — so
 * the scroll keeps running for as long as the thumb holds it, and the return to centre is published
 * as a 0 the moment it arrives.
 */
internal class GamepadStickRepeat(
  private val emit: (Float) -> Unit,
  private val post: (delayMs: Long, action: () -> Unit) -> Unit,
  private val cancel: (action: () -> Unit) -> Unit,
) {
  private var axisY = 0f
  private var repeating = false
  /** The window whose reading is being repeated; only releasing that window stops the rhythm. */
  private var source: String? = null
  private val tick: () -> Unit = { repeatLastReading() }

  private fun repeatLastReading() {
    if (!repeating) return
    emit(axisY)
    post(REPEAT_MS, tick)
  }

  /** One reading from `window`, as the stick is right now. */
  fun onReading(window: String, value: Float) {
    axisY = value.coerceIn(-1f, 1f)
    source = window
    emit(axisY)
    if (axisY == 0f) {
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
    source = null
    stopRepeat()
    if (axisY == 0f) return
    axisY = 0f
    emit(0f)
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
