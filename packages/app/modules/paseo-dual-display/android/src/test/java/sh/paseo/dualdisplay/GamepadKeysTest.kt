package sh.paseo.dualdisplay

import android.view.InputDevice
import android.view.KeyEvent
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class GamepadKeysTest {
  private val noGamepadButtons: (Int) -> Boolean = { false }
  private val gamepadButtons: (Int) -> Boolean = { it == KeyEvent.KEYCODE_BUTTON_A }

  private fun routed(
    keyCode: Int,
    source: Int,
    deviceId: Int,
    isGamepadButton: (Int) -> Boolean = noGamepadButtons,
  ): Boolean = GamepadKeys.isGamepadKey(
    keyCode = keyCode,
    source = source,
    deviceId = deviceId,
    isGamepadButton = isGamepadButton,
  )

  @Test
  fun `gamepad buttons are routed even without a gamepad source`() {
    assertTrue(
      routed(
        keyCode = KeyEvent.KEYCODE_BUTTON_A,
        source = InputDevice.SOURCE_KEYBOARD,
        deviceId = 5,
        isGamepadButton = gamepadButtons,
      ),
    )
  }

  @Test
  fun `an explicit gamepad button is routed regardless of source`() {
    assertTrue(
      routed(
        keyCode = KeyEvent.KEYCODE_BUTTON_L1,
        source = InputDevice.SOURCE_JOYSTICK,
        deviceId = 5,
        isGamepadButton = { it == KeyEvent.KEYCODE_BUTTON_L1 },
      ),
    )
  }

  @Test
  fun `a gamepad source does not route punctuation without an explicit button`() {
    assertFalse(routed(KeyEvent.KEYCODE_COMMA, InputDevice.SOURCE_GAMEPAD, 5))
  }

  @Test
  fun `a gamepad source does not route numpad digits`() {
    assertFalse(routed(KeyEvent.KEYCODE_NUMPAD_1, InputDevice.SOURCE_GAMEPAD, 5))
  }

  @Test
  fun `a combined source does not bypass the button allowlist`() {
    val source = InputDevice.SOURCE_GAMEPAD or InputDevice.SOURCE_JOYSTICK

    assertFalse(routed(KeyEvent.KEYCODE_F1, source, 5))
  }

  @Test
  fun `a real keyboard keeps its punctuation and numpad keys`() {
    assertFalse(routed(KeyEvent.KEYCODE_COMMA, InputDevice.SOURCE_KEYBOARD, 3))
    assertFalse(routed(KeyEvent.KEYCODE_PERIOD, InputDevice.SOURCE_KEYBOARD, 3))
    assertFalse(routed(KeyEvent.KEYCODE_NUMPAD_1, InputDevice.SOURCE_KEYBOARD, 3))
  }

  @Test
  fun `enter from a gamepad reaches the text field`() {
    assertFalse(routed(KeyEvent.KEYCODE_ENTER, InputDevice.SOURCE_JOYSTICK, 5))
  }

  @Test
  fun `text keys from a gamepad are not routed`() {
    val textKeys = listOf(
      KeyEvent.KEYCODE_A,
      KeyEvent.KEYCODE_Z,
      KeyEvent.KEYCODE_0,
      KeyEvent.KEYCODE_9,
      KeyEvent.KEYCODE_DEL,
      KeyEvent.KEYCODE_FORWARD_DEL,
      KeyEvent.KEYCODE_SPACE,
      KeyEvent.KEYCODE_NUMPAD_ENTER,
    )

    for (keyCode in textKeys) {
      assertFalse("keyCode $keyCode", routed(keyCode, InputDevice.SOURCE_GAMEPAD, 5))
    }
  }

  @Test
  fun `back from a gamepad is not routed`() {
    assertFalse(routed(KeyEvent.KEYCODE_BACK, InputDevice.SOURCE_GAMEPAD, 5))
  }

  @Test
  fun `adb injected back is not routed`() {
    assertFalse(routed(KeyEvent.KEYCODE_BACK, InputDevice.SOURCE_KEYBOARD, -1))
  }

  @Test
  fun `adb injected dpad is routed`() {
    assertTrue(routed(KeyEvent.KEYCODE_DPAD_DOWN, InputDevice.SOURCE_KEYBOARD, -1))
  }

  @Test
  fun `dpad from a gamepad source is routed`() {
    assertTrue(routed(KeyEvent.KEYCODE_DPAD_UP, InputDevice.SOURCE_GAMEPAD, 5))
  }

  @Test
  fun `a real keyboard keeps its arrow keys`() {
    assertFalse(routed(KeyEvent.KEYCODE_DPAD_DOWN, InputDevice.SOURCE_KEYBOARD, 3))
  }

  @Test
  fun `a standalone dpad source is not a gamepad`() {
    assertFalse(routed(KeyEvent.KEYCODE_DPAD_RIGHT, InputDevice.SOURCE_DPAD, 3))
  }

  @Test
  fun `adb injected letters are not routed`() {
    assertFalse(routed(KeyEvent.KEYCODE_A, InputDevice.SOURCE_KEYBOARD, -1))
  }
}
