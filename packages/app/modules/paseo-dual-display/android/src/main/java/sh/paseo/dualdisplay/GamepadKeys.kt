package sh.paseo.dualdisplay

import android.view.InputDevice
import android.view.KeyEvent

/**
 * Decides which key events belong to the gamepad router. Everything the router does not claim is
 * handed back to the previous window callback, so the IME, the hardware-keyboard module and the
 * app's own navigation keep working.
 */
internal object GamepadKeys {
  private val DPAD_KEYS = setOf(
    KeyEvent.KEYCODE_DPAD_UP,
    KeyEvent.KEYCODE_DPAD_DOWN,
    KeyEvent.KEYCODE_DPAD_LEFT,
    KeyEvent.KEYCODE_DPAD_RIGHT,
  )

  /** Whether this key is one of the four directions, which a hat can report instead (P2-33). */
  fun isDirectionKey(keyCode: Int): Boolean = keyCode in DPAD_KEYS

  // SOURCE_KEYBOARD, SOURCE_DPAD and SOURCE_GAMEPAD all share the SOURCE_CLASS_BUTTON bit, so the
  // whole constant is matched instead of the shared class bit.
  fun isGamepadSource(source: Int): Boolean =
    (source and InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD ||
      (source and InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK

  /** Keys the user must be able to type with, even when a gamepad reports them. */
  private fun isTextKey(keyCode: Int): Boolean =
    keyCode in KeyEvent.KEYCODE_A..KeyEvent.KEYCODE_Z ||
      keyCode in KeyEvent.KEYCODE_0..KeyEvent.KEYCODE_9 ||
      keyCode == KeyEvent.KEYCODE_DEL ||
      keyCode == KeyEvent.KEYCODE_FORWARD_DEL ||
      keyCode == KeyEvent.KEYCODE_ENTER ||
      keyCode == KeyEvent.KEYCODE_NUMPAD_ENTER ||
      keyCode == KeyEvent.KEYCODE_SPACE

  fun isGamepadKey(
    keyCode: Int,
    source: Int,
    deviceId: Int,
    isGamepadButton: (Int) -> Boolean,
  ): Boolean {
    // BACK is navigation, not a gamepad button: the router forwards it from the bottom window and
    // leaves it to the activity on the top window.
    if (keyCode == KeyEvent.KEYCODE_BACK) return false
    if (isTextKey(keyCode)) return false
    // Direction keys are ordinary navigation on a real keyboard, so they are only claimed when the
    // event really comes from a gamepad, or from the virtual device `adb shell input` uses.
    if (keyCode in DPAD_KEYS) return isGamepadSource(source) || deviceId < 0
    // A gamepad source alone is not enough: it also reports text, punctuation and numpad keys.
    // Android's explicit gamepad-button predicate is the allowlist for non-DPAD controls.
    return isGamepadButton(keyCode)
  }

  /** `KEYCODE_BUTTON_A` becomes `BUTTON_A`; unknown codes keep their numeric form. */
  fun keyName(keyCode: Int): String = KeyEvent.keyCodeToString(keyCode).removePrefix("KEYCODE_")
}
