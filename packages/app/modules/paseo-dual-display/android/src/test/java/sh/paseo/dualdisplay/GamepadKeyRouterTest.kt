package sh.paseo.dualdisplay

import android.view.KeyEvent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class GamepadKeyRouterTest {
  @Test
  fun `up without down is repaired with a synthetic down`() {
    val events = GamepadKeySequence().route(KeyEvent.ACTION_UP, KeyEvent.KEYCODE_BUTTON_A, 0)

    assertEquals(listOf(KeyEvent.ACTION_DOWN, KeyEvent.ACTION_UP), events.map { it.action })
    assertEquals(listOf(true, false), events.map { it.synthetic })
  }

  @Test
  fun `a repeat without its down is repaired once and keeps the repeat`() {
    val events = GamepadKeySequence().route(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_DPAD_DOWN, 1)

    assertEquals(listOf(KeyEvent.ACTION_DOWN, KeyEvent.ACTION_DOWN), events.map { it.action })
    assertEquals(listOf(true, false), events.map { it.synthetic })
  }

  @Test
  fun `paired down and up are emitted once without synthesis`() {
    val sequence = GamepadKeySequence()
    val apertures = listOf(
      sequence.route(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_BUTTON_A, 0),
      sequence.route(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_BUTTON_A, 2),
      sequence.route(KeyEvent.ACTION_UP, KeyEvent.KEYCODE_BUTTON_A, 0),
    )

    assertEquals(listOf(false), apertures[0].map { it.synthetic })
    assertEquals(listOf(false), apertures[1].map { it.synthetic })
    assertEquals(listOf(false), apertures[2].map { it.synthetic })
  }

  @Test
  fun `back repeat is not forwarded after the initial press`() {
    val policy = BackPressPolicy()
    var calls = 0
    val forward = { calls++; true }

    assertTrue(policy.dispatch(KeyEvent.ACTION_DOWN, 0, forward))
    assertTrue(policy.dispatch(KeyEvent.ACTION_DOWN, 1, forward))
    assertTrue(policy.dispatch(KeyEvent.ACTION_UP, 0, forward))
    assertEquals(1, calls)
  }

  @Test
  fun `a second press returns again after the previous one finished`() {
    val policy = BackPressPolicy()
    var calls = 0
    val forward = { calls++; true }

    policy.dispatch(KeyEvent.ACTION_DOWN, 0, forward)
    policy.dispatch(KeyEvent.ACTION_UP, 0, forward)
    policy.dispatch(KeyEvent.ACTION_DOWN, 0, forward)
    policy.dispatch(KeyEvent.ACTION_UP, 0, forward)

    assertEquals(2, calls)
  }

  @Test
  fun `unhandled back stays available to the previous callback`() {
    val policy = BackPressPolicy()
    val down = policy.dispatch(KeyEvent.ACTION_DOWN, 0) { false }

    assertFalse(down)
    // The UP must not be swallowed either, otherwise the press would look cancelled to the system.
    assertFalse(policy.dispatch(KeyEvent.ACTION_UP, 0) { false })
  }

  @Test
  fun `a repeat without an active press is not forwarded`() {
    val policy = BackPressPolicy()
    var calls = 0

    assertFalse(policy.dispatch(KeyEvent.ACTION_DOWN, 1) { calls++; true })
    assertEquals(0, calls)
  }
}
