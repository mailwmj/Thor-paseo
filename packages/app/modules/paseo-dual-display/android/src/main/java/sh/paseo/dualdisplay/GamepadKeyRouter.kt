package sh.paseo.dualdisplay

import android.util.Log
import android.view.KeyEvent
import android.view.Window
import java.util.Collections
import java.util.IdentityHashMap

/**
 * Wraps a window callback so gamepad key events reach JS from whichever screen has focus. The
 * previous callback is always preserved and called for everything else, and installing twice on
 * the same window is a no-op so repeated resumes cannot stack wrappers.
 */
internal class GamepadKeyRouter(
  private val emit: (KeyEvent, String) -> Unit,
  private val onBottomBack: () -> Unit,
) {
  private val observed = Collections.newSetFromMap(IdentityHashMap<Window, Boolean>())

  fun observe(window: Window, screen: String) {
    if (!observed.add(window)) return
    val previous = window.callback
    window.callback = RoutedWindowCallback(previous, screen, emit, onBottomBack)
    Log.i(LOG_TAG, "keys installed screen=$screen previous=${previous?.javaClass?.name}")
  }

  fun release(window: Window) {
    if (!observed.remove(window)) return
    val callback = window.callback
    if (callback is RoutedWindowCallback) window.callback = callback.previous
  }

  fun releaseAll() {
    observed.toList().forEach { release(it) }
  }

  internal companion object {
    const val SCREEN_TOP = "top"
    const val SCREEN_BOTTOM = "bottom"
  }

  private class RoutedWindowCallback(
    val previous: Window.Callback,
    private val screen: String,
    private val emit: (KeyEvent, String) -> Unit,
    private val onBottomBack: () -> Unit,
  ) : Window.Callback by previous {
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
      if (event.flags and KeyEvent.FLAG_SOFT_KEYBOARD != 0) return previous.dispatchKeyEvent(event)
      if (event.action != KeyEvent.ACTION_DOWN && event.action != KeyEvent.ACTION_UP) {
        return previous.dispatchKeyEvent(event)
      }
      // The bottom window is focusable from the start, so BACK arrives here instead of reaching
      // the activity. Forwarding it keeps one back behaviour on both screens, and consuming it
      // stops the dialog from cancelling the bottom screen.
      if (event.keyCode == KeyEvent.KEYCODE_BACK && screen == SCREEN_BOTTOM) {
        // One press is one back: only ACTION_DOWN is forwarded, ACTION_UP is swallowed so the
        // dialog cannot handle it either.
        if (event.action == KeyEvent.ACTION_DOWN) onBottomBack()
        return true
      }
      val routed = GamepadKeys.isGamepadKey(
        keyCode = event.keyCode,
        source = event.source,
        deviceId = event.deviceId,
        isGamepadButton = KeyEvent::isGamepadButton,
      )
      if (!routed) return previous.dispatchKeyEvent(event)
      emit(event, screen)
      return true
    }
  }
}
