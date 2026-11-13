package sh.paseo.dualdisplay

import android.util.Log
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.Window
import java.util.IdentityHashMap

/**
 * Wraps a window callback so gamepad key events reach JS from whichever screen has focus. The
 * previous callback is always preserved and called for everything else, and installing twice on the
 * same window is a no-op so repeated resumes cannot stack wrappers.
 */
internal class GamepadKeyRouter(
  private val emit: (KeyEvent, String, Boolean) -> Unit,
  private val onBottomBack: () -> Boolean,
  private val sticks: GamepadSticks,
  private val hat: GamepadHatPresses,
) {
  private val observed = ObservedWindows<Window, RoutedWindowCallback>()
  private val keySequence = GamepadKeySequence()

  /** Number of windows currently wrapped; logged so leak checks have a number, not an impression. */
  val observedCount: Int get() = observed.size

  fun observe(window: Window, screen: String) {
    if (observed.installedFor(window) != null) return
    val previous = window.callback
    val callback =
      RoutedWindowCallback(previous, screen, emit, onBottomBack, keySequence, sticks, hat)
    window.callback = callback
    observed.install(window, callback)
    Log.i(
      LOG_TAG,
      "keys installed screen=$screen observed=$observedCount previous=${previous?.javaClass?.name}",
    )
  }

  fun release(window: Window) {
    val callback = observed.remove(window) ?: return
    // Invalidate before restoring: a later wrapper (keyboard controller, a dialog) can sit on top of
    // ours and keep holding it, and an invalidated callback passes keys through instead of emitting
    // or swallowing them (P1 review I4).
    callback.invalidate()
    val restored = window.callback === callback
    if (restored) window.callback = callback.previous
    Log.i(LOG_TAG, "keys released observed=$observedCount restored=$restored")
  }

  fun releaseAll() {
    Log.i(LOG_TAG, "keys release-all observed=$observedCount")
    observed.snapshot().forEach { release(it) }
    keySequence.clear()
  }

  internal companion object {
    const val SCREEN_TOP = "top"
    const val SCREEN_BOTTOM = "bottom"
  }
}

/**
 * Keeps the top window's wrapper installed exactly while the second screen is in use.
 *
 * Installing and releasing are a pair, and repeating either is a no-op: this is called on every
 * state change, and a release must never be skipped just because the previous state was already
 * "off". See P2-02 review, important 4.
 */
internal class KeyRoutingGate<W : Any>(
  private val observe: (W) -> Unit,
  private val release: (W) -> Unit,
) {
  /** The window the wrapper is actually installed on; null when nothing is installed. */
  var installedWindow: W? = null
    private set

  val isRouting: Boolean get() = installedWindow != null

  /**
   * Installs on `target` or releases what is installed. The installed window is remembered rather
   * than the boolean, because the activity can be replaced while routing stays "on": the old window
   * must be released before the new one is wrapped, even if the old activity has not stopped yet
   * (P2-02 review, important 2).
   */
  fun update(enabled: Boolean, target: W?) {
    if (!enabled || target == null) {
      val installed = installedWindow ?: return
      installedWindow = null
      release(installed)
      return
    }
    val installed = installedWindow
    if (installed === target) return
    if (installed != null) {
      installedWindow = null
      release(installed)
    }
    observe(target)
    installedWindow = target
  }
}

/**
 * The keys one wrapped window is allowed to consume.
 *
 * The decision lives here rather than inline in the callback so it can be tested without a real
 * [KeyEvent]: releasing a window has to stop it from emitting and from swallowing BACK even when an
 * outer wrapper still holds it.
 */
internal class RoutedKeyGate(private val keySequence: GamepadKeySequence) {
  private var live = true

  /** A released window emits nothing of its own, stick readings included. */
  val isLive: Boolean get() = live

  fun invalidate() {
    live = false
    keySequence.clear()
  }

  /**
   * P2-33: a d-pad key from a device whose cross already arrives as hat axes is the same press a
   * second time — the hat has emitted it — so it is swallowed rather than emitted or handed on.
   */
  fun decide(
    keyCode: Int,
    screen: String,
    deviceReportsHat: Boolean,
    isGamepadKey: () -> Boolean,
  ): RoutedKeyDecision {
    if (!live) return RoutedKeyDecision.PASS_THROUGH
    // The bottom window is focusable from creation, so BACK arrives here instead of reaching the
    // activity.
    if (keyCode == KeyEvent.KEYCODE_BACK && screen == GamepadKeyRouter.SCREEN_BOTTOM) {
      return RoutedKeyDecision.HANDLE_BACK
    }
    if (deviceReportsHat && GamepadKeys.isDirectionKey(keyCode)) return RoutedKeyDecision.SWALLOW
    return if (isGamepadKey()) RoutedKeyDecision.EMIT_GAMEPAD else RoutedKeyDecision.PASS_THROUGH
  }
}

internal enum class RoutedKeyDecision {
  EMIT_GAMEPAD,
  HANDLE_BACK,
  /** A key this window owns and must neither emit nor hand on: the hat already sent it (P2-33). */
  SWALLOW,
  PASS_THROUGH,
}

internal class RoutedWindowCallback(
  val previous: Window.Callback,
  private val screen: String,
  private val emit: (KeyEvent, String, Boolean) -> Unit,
  private val onBottomBack: () -> Boolean,
  private val keySequence: GamepadKeySequence,
  private val sticks: GamepadSticks,
  private val hat: GamepadHatPresses,
) : Window.Callback by previous {
  private val backPress = BackPressPolicy()
  private val gate = RoutedKeyGate(keySequence)
  /**
   * Ends what this window was holding here, once it stops receiving the readings that would end it:
   * the cross's direction and both sticks (P2-33).
   */
  private val holds = HoldReleasePolicy { window ->
    hat.onReleased(window)
    sticks.onReleased(window)
  }

  /** Stops this callback from emitting or swallowing keys even if something still holds it. */
  fun invalidate() {
    gate.invalidate()
    // A released window must not keep repeating a reading it will never correct (card P2-14 §5
    // item 2): the rhythm ends with the window that was feeding it. A held direction is released
    // for the same reason (P2-30).
    sticks.onReleased(screen)
    hat.onReleased(screen)
  }

  /**
   * A window that lost focus stops receiving motion events, so the direction it was holding would
   * repeat until the app paused (P2-30 review, blocker). The release is the one its own reading
   * would have produced, sent to the window that was holding the direction.
   */
  override fun onWindowFocusChanged(hasFocus: Boolean) {
    holds.onWindowFocusChanged(screen, hasFocus)
    previous.onWindowFocusChanged(hasFocus)
  }

  /**
   * The stick and the cross are axes, not keys: both arrive as generic motion events, from the
   * window that has focus. Only a pad's own axes are claimed; everything else (mouse wheel, hover,
   * a keyboard) goes back to the previous callback untouched.
   */
  override fun dispatchGenericMotionEvent(event: MotionEvent): Boolean {
    if (!gate.isLive) return previous.dispatchGenericMotionEvent(event)
    if (event.action != MotionEvent.ACTION_MOVE) return previous.dispatchGenericMotionEvent(event)
    if (!GamepadKeys.isGamepadSource(event.source)) {
      return previous.dispatchGenericMotionEvent(event)
    }
    val device = event.device ?: return previous.dispatchGenericMotionEvent(event)
    // P2-30: the Thor pad's d-pad is hat axes, so the cross arrives here rather than as keys.
    var handled = false
    if (device.getMotionRange(MotionEvent.AXIS_HAT_X) != null ||
      device.getMotionRange(MotionEvent.AXIS_HAT_Y) != null
    ) {
      hat.onReading(
        screen,
        event.getAxisValue(MotionEvent.AXIS_HAT_X),
        event.getAxisValue(MotionEvent.AXIS_HAT_Y),
        event.deviceId,
        event.source,
      )
      handled = true
    }
    // A device's axis set decides which sticks exist; reading an absent axis always answers 0, and
    // a trigger pull must not look like a stick returning to the centre (P2-33: both sticks).
    if (sticks.onMotion(screen, event)) handled = true
    return if (handled) true else previous.dispatchGenericMotionEvent(event)
  }

  override fun dispatchKeyEvent(event: KeyEvent): Boolean {
    if (event.flags and KeyEvent.FLAG_SOFT_KEYBOARD != 0) return previous.dispatchKeyEvent(event)
    if (event.action != KeyEvent.ACTION_DOWN && event.action != KeyEvent.ACTION_UP) {
      return previous.dispatchKeyEvent(event)
    }
    val decision = gate.decide(event.keyCode, screen, hat.reportsHat(event.deviceId)) {
      GamepadKeys.isGamepadKey(
        keyCode = event.keyCode,
        source = event.source,
        deviceId = event.deviceId,
        isGamepadButton = KeyEvent::isGamepadButton,
      )
    }
    return when (decision) {
      RoutedKeyDecision.PASS_THROUGH -> previous.dispatchKeyEvent(event)
      RoutedKeyDecision.SWALLOW -> true
      // Forward one initial DOWN and swallow its repeats/UP so a long press cannot invoke the
      // dispatcher more than once. If the activity is unavailable, preserve default system handling
      // by delegating to the previous callback.
      RoutedKeyDecision.HANDLE_BACK ->
        if (backPress.dispatch(event.action, event.repeatCount, onBottomBack)) {
          true
        } else {
          previous.dispatchKeyEvent(event)
        }
      RoutedKeyDecision.EMIT_GAMEPAD -> {
        keySequence.route(event.action, event.keyCode, event.repeatCount).forEach { action ->
          emit(action.toKeyEvent(event), screen, action.synthetic)
        }
        true
      }
    }
  }
}

/**
 * Windows the router has wrapped, keyed by identity, together with the callback it installed.
 *
 * Every window belongs to exactly one activity, so a release always targets that one window. An
 * activity that is no longer the current one still owns the window the router wrapped: skipping its
 * release leaves a wrapped callback pointing at the dead activity, which keeps it alive and keeps
 * sinking keys into a window nobody shows (P1 review I3, F1 review I5). Keeping the installed
 * callback is what lets a release invalidate it even when an outer wrapper is on top.
 */
internal class ObservedWindows<T : Any, C : Any> {
  private val windows = IdentityHashMap<T, C>()

  val size: Int get() = windows.size

  fun install(window: T, callback: C) {
    windows[window] = callback
  }

  fun installedFor(window: T): C? = windows[window]

  fun remove(window: T): C? = windows.remove(window)

  fun snapshot(): List<T> = windows.keys.toList()
}

/**
 * One gamepad action to emit. A repair action only carries the new action and is turned into a
 * [KeyEvent] by the router, which keeps the sequence logic free of platform types.
 */
internal data class RoutedAction(val action: Int, val synthetic: Boolean) {
  /** Reuses the incoming event unless the action itself has to change. */
  fun toKeyEvent(event: KeyEvent): KeyEvent = when {
    // A repaired press must look like a fresh press, not like a repeat of one.
    synthetic -> KeyEvent.changeAction(KeyEvent(event, event.eventTime, 0), action)
    action == event.action -> event
    else -> KeyEvent.changeAction(event, action)
  }
}

/** Pairs gamepad UP events with a DOWN, repairing an upstream lost first DOWN when necessary. */
internal class GamepadKeySequence {
  private val pressed = mutableSetOf<Int>()

  fun route(action: Int, keyCode: Int, repeatCount: Int): List<RoutedAction> {
    if (action == KeyEvent.ACTION_DOWN) {
      val wasPressed = !pressed.add(keyCode)
      // A repeat without a DOWN before it means the initial DOWN never reached us.
      if (repeatCount > 0 && !wasPressed) {
        return listOf(
          RoutedAction(KeyEvent.ACTION_DOWN, synthetic = true),
          RoutedAction(KeyEvent.ACTION_DOWN, synthetic = false),
        )
      }
      return listOf(RoutedAction(KeyEvent.ACTION_DOWN, synthetic = false))
    }
    if (action != KeyEvent.ACTION_UP) return emptyList()
    val hadDown = pressed.remove(keyCode)
    return if (hadDown) {
      listOf(RoutedAction(KeyEvent.ACTION_UP, synthetic = false))
    } else {
      listOf(
        RoutedAction(KeyEvent.ACTION_DOWN, synthetic = true),
        RoutedAction(KeyEvent.ACTION_UP, synthetic = false),
      )
    }
  }

  fun clear() {
    pressed.clear()
  }
}

/** Implements Android BACK's one-press semantics for the bottom presentation. */
internal class BackPressPolicy {
  private var dispatched = false

  fun dispatch(action: Int, repeatCount: Int, forward: () -> Boolean): Boolean {
    if (action == KeyEvent.ACTION_DOWN) {
      if (dispatched) return true
      if (repeatCount != 0) return false
      dispatched = forward()
      return dispatched
    }
    if (action == KeyEvent.ACTION_UP && dispatched) {
      dispatched = false
      return true
    }
    return false
  }
}
