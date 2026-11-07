package sh.paseo.dualdisplay

import android.view.InputDevice
import android.view.KeyEvent
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class GamepadKeysTest {
  private val noGamepadButtons: (Int) -> Boolean = { false }
  private val gamepadButtons: (Int) -> Boolean = { it == KeyEvent.KEYCODE_BUTTON_A }

  @Test
  fun `gamepad buttons are routed even without a gamepad source`() {
    assertTrue(
      GamepadKeys.isGamepadKey(
        keyCode = KeyEvent.KEYCODE_BUTTON_A,
        source = InputDevice.SOURCE_KEYBOARD,
        deviceId = 5,
        isGamepadButton = gamepadButtons,
      ),
    )
  }

  @Test
  fun `gamepad source is routed for any key`() {
    assertTrue(
      GamepadKeys.isGamepadKey(
        keyCode = KeyEvent.KEYCODE_ENTER,
        source = InputDevice.SOURCE_JOYSTICK,
        deviceId = 5,
        isGamepadButton = noGamepadButtons,
      ),
    )
  }

  @Test
  fun `adb injected dpad is routed`() {
    assertTrue(
      GamepadKeys.isGamepadKey(
        keyCode = KeyEvent.KEYCODE_DPAD_DOWN,
        source = InputDevice.SOURCE_KEYBOARD,
        deviceId = -1,
        isGamepadButton = noGamepadButtons,
      ),
    )
  }

  @Test
  fun `a real keyboard keeps its arrow keys`() {
    assertFalse(
      GamepadKeys.isGamepadKey(
        keyCode = KeyEvent.KEYCODE_DPAD_DOWN,
        source = InputDevice.SOURCE_KEYBOARD,
        deviceId = 3,
        isGamepadButton = noGamepadButtons,
      ),
    )
  }

  @Test
  fun `adb injected letters are not routed`() {
    assertFalse(
      GamepadKeys.isGamepadKey(
        keyCode = KeyEvent.KEYCODE_A,
        source = InputDevice.SOURCE_KEYBOARD,
        deviceId = -1,
        isGamepadButton = noGamepadButtons,
      ),
    )
  }
}
