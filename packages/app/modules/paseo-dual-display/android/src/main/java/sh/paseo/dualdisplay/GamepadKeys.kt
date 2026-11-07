package sh.paseo.dualdisplay

import android.view.InputDevice
import android.view.KeyEvent

/**
 * Decides which key events belong to the gamepad router. Everything that is not a gamepad key is
 * handed back to the previous window callback, so the hardware-keyboard module and IME keep working.
 */
internal object GamepadKeys {
  private val DPAD_KEYS = setOf(
    KeyEvent.KEYCODE_DPAD_UP,
    KeyEvent.KEYCODE_DPAD_DOWN,
    KeyEvent.KEYCODE_DPAD_LEFT,
    KeyEvent.KEYCODE_DPAD_RIGHT,
  )

  // A KeyEvent carries exactly one source, and SOURCE_KEYBOARD/DPAD/GAMEPAD all share the
  // SOURCE_CLASS_BUTTON bit, so the values are compared instead of masked.
  private fun isGamepadSource(source: Int): Boolean =
    source == InputDevice.SOURCE_GAMEPAD ||
      source == InputDevice.SOURCE_JOYSTICK ||
      source == InputDevice.SOURCE_DPAD

  fun isGamepadKey(
    keyCode: Int,
    source: Int,
    deviceId: Int,
    isGamepadButton: (Int) -> Boolean,
  ): Boolean {
    if (isGamepadButton(keyCode)) return true
    if (isGamepadSource(source)) return true
    // `adb shell input keyevent` injects from a virtual keyboard (negative device id), so the PoC
    // acceptance would never reach the router without this. A real keyboard has a real device id
    // and keeps its arrow keys.
    return deviceId < 0 && keyCode in DPAD_KEYS
  }

  /** `KEYCODE_BUTTON_A` becomes `BUTTON_A`; unknown codes keep their numeric form. */
  fun keyName(keyCode: Int): String = KeyEvent.keyCodeToString(keyCode).removePrefix("KEYCODE_")
}
