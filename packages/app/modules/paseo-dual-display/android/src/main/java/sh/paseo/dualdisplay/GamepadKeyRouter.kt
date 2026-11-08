package sh.paseo.dualdisplay

import android.util.Log
import android.view.KeyEvent
import android.view.Window
import java.util.Collections
import java.util.IdentityHashMap

/**
 * Wraps a window callback so gamepad key events reach JS from whichever screen has focus. The
 * previous callback is always preserved and called for everything else, and installing twice on the
 * same window is a no-op so repeated resumes cannot stack wrappers.
 */
internal class GamepadKeyRouter(
  private val emit: (KeyEvent, String, Boolean) -> Unit,
  private val onBottomBack: () -> Boolean,
) {
  private val observed = ObservedWindowSet<Window>()
  private val keySequence = GamepadKeySequence()

  /** Number of windows currently wrapped; logged so leak checks have a number, not an impression. */
  val observedCount: Int get() = observed.size

  fun observe(window: Window, screen: String) {
    if (!observed.add(window)) return
    val previous = window.callback
    window.callback = RoutedWindowCallback(previous, screen, emit, onBottomBack, keySequence)
    Log.i(LOG_TAG, "keys installed screen=$screen observed=$observedCount previous=${previous?.javaClass?.name}")
  }

  fun release(window: Window) {
    if (!observed.remove(window)) return
    val callback = window.callback
    if (callback is RoutedWindowCallback) window.callback = callback.previous
    Log.i(LOG_TAG, "keys released observed=$observedCount")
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

  private class RoutedWindowCallback(
    val previous: Window.Callback,
    private val screen: String,
    private val emit: (KeyEvent, String, Boolean) -> Unit,
    private val onBottomBack: () -> Boolean,
    private val keySequence: GamepadKeySequence,
  ) : Window.Callback by previous {
    private val backPress = BackPressPolicy()

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
      if (event.flags and KeyEvent.FLAG_SOFT_KEYBOARD != 0) return previous.dispatchKeyEvent(event)
      if (event.action != KeyEvent.ACTION_DOWN && event.action != KeyEvent.ACTION_UP) {
        return previous.dispatchKeyEvent(event)
      }
      // The bottom window is focusable from creation, so BACK arrives here instead of reaching
      // the activity. Forward one initial DOWN and swallow its repeats/UP so a long press cannot
      // invoke the dispatcher more than once. If the activity is unavailable, preserve default
      // system handling by delegating to the previous callback.
      if (event.keyCode == KeyEvent.KEYCODE_BACK && screen == SCREEN_BOTTOM) {
        val handled = backPress.dispatch(event.action, event.repeatCount, onBottomBack)
        return if (handled) true else previous.dispatchKeyEvent(event)
      }
      val routed = GamepadKeys.isGamepadKey(
        keyCode = event.keyCode,
        source = event.source,
        deviceId = event.deviceId,
        isGamepadButton = KeyEvent::isGamepadButton,
      )
      if (!routed) return previous.dispatchKeyEvent(event)
      keySequence.route(event.action, event.keyCode, event.repeatCount).forEach { action ->
        emit(action.toKeyEvent(event), screen, action.synthetic)
      }
      return true
    }
  }
}

/**
 * Windows the router has wrapped, keyed by identity.
 *
 * Every window belongs to exactly one activity, so a release always targets that one window. An
 * activity that is no longer the current one still owns the window the router wrapped: skipping its
 * release leaves a wrapped callback pointing at the dead activity, which keeps it alive and keeps
 * sinking keys into a window nobody shows (P1 review I3, F1 review I5).
 */
internal class ObservedWindowSet<T : Any> {
  private val windows: MutableSet<T> = Collections.newSetFromMap(IdentityHashMap())

  val size: Int get() = windows.size

  fun add(window: T): Boolean = windows.add(window)

  fun remove(window: T): Boolean = windows.remove(window)

  fun snapshot(): List<T> = windows.toList()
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
