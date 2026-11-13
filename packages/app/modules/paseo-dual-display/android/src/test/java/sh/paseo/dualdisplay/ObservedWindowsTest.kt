package sh.paseo.dualdisplay

import android.view.KeyEvent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

class RoutedKeyGateTest {
  private val gamepad: () -> Boolean = { true }
  private val notGamepad: () -> Boolean = { false }

  @Test
  fun `a live gate hands gamepad keys to JS and BACK on the bottom screen to the activity`() {
    val gate = RoutedKeyGate(GamepadKeySequence())

    assertEquals(
      RoutedKeyDecision.EMIT_GAMEPAD,
      gate.decide(KeyEvent.KEYCODE_BUTTON_A, GamepadKeyRouter.SCREEN_BOTTOM, deviceReportsHat = false, gamepad),
    )
    assertEquals(
      RoutedKeyDecision.HANDLE_BACK,
      gate.decide(KeyEvent.KEYCODE_BACK, GamepadKeyRouter.SCREEN_BOTTOM, deviceReportsHat = false, notGamepad),
    )
    // The top screen keeps its own BACK handling.
    assertEquals(
      RoutedKeyDecision.PASS_THROUGH,
      gate.decide(KeyEvent.KEYCODE_BACK, GamepadKeyRouter.SCREEN_TOP, deviceReportsHat = false, notGamepad),
    )
  }

  @Test
  fun `a released gate passes every key through instead of consuming it`() {
    // L3: another wrapper can sit on top of ours and keep calling it after the window was released.
    // A dead window must not emit and must not swallow BACK.
    val gate = RoutedKeyGate(GamepadKeySequence())
    gate.invalidate()

    assertEquals(
      RoutedKeyDecision.PASS_THROUGH,
      gate.decide(KeyEvent.KEYCODE_BUTTON_A, GamepadKeyRouter.SCREEN_BOTTOM, deviceReportsHat = false, gamepad),
    )
    assertEquals(
      RoutedKeyDecision.PASS_THROUGH,
      gate.decide(KeyEvent.KEYCODE_BACK, GamepadKeyRouter.SCREEN_BOTTOM, deviceReportsHat = false, gamepad),
    )
  }

  @Test
  fun `releasing a gate clears the pressed keys so the next UP is not paired with a stale DOWN`() {
    val sequence = GamepadKeySequence()
    val gate = RoutedKeyGate(sequence)
    sequence.route(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_BUTTON_A, 0)

    gate.invalidate()

    // A window that never saw the DOWN that started this press would swallow its UP; the repair
    // path has to be back on.
    val actions = sequence.route(KeyEvent.ACTION_UP, KeyEvent.KEYCODE_BUTTON_A, 0)
    assertEquals(listOf(KeyEvent.ACTION_DOWN, KeyEvent.ACTION_UP), actions.map { it.action })
    assertEquals(listOf(true, false), actions.map { it.synthetic })
  }
}

class ObservedWindowsTest {
  private class FakeWindow(val name: String) {
    override fun toString(): String = name
  }

  private class FakeCallback(val window: FakeWindow)

  @Test
  fun `releasing a window that is no longer current still removes it`() {
    // L2: the old activity is destroyed after the new one resumed. Its own window must come out,
    // otherwise the wrapped callback keeps the dead activity reachable and keeps sinking keys.
    val set = ObservedWindows<FakeWindow, FakeCallback>()
    val oldWindow = FakeWindow("old")
    val newWindow = FakeWindow("new")
    val oldCallback = FakeCallback(oldWindow)

    set.install(oldWindow, oldCallback)
    set.install(newWindow, FakeCallback(newWindow))
    assertEquals(2, set.size)

    assertSame(oldCallback, set.remove(oldWindow))
    assertNull(set.remove(oldWindow))
    assertEquals(1, set.size)
    assertEquals(listOf(newWindow), set.snapshot())
  }

  @Test
  fun `ten home-and-return cycles do not grow the observed set`() {
    // V5's invariant, at the level the router owns it.
    val set = ObservedWindows<FakeWindow, FakeCallback>()
    var window = FakeWindow("activity-0")
    set.install(window, FakeCallback(window))

    repeat(10) { cycle ->
      val next = FakeWindow("activity-${cycle + 1}")
      set.install(next, FakeCallback(next))
      set.remove(window)
      window = next
      assertEquals(1, set.size)
    }
  }

  @Test
  fun `identity decides membership, not equality`() {
    // Two activities can produce windows that compare equal; wrapping one must not make the other
    // look observed or get released by mistake.
    val set = ObservedWindows<FakeWindow, FakeCallback>()
    val first = FakeWindow("same")
    val second = FakeWindow("same")

    set.install(first, FakeCallback(first))
    set.install(second, FakeCallback(second))
    assertEquals(2, set.size)

    set.remove(first)
    assertNull(set.remove(first))
    assertEquals(listOf(second), set.snapshot())
  }

  @Test
  fun `the installed callback comes back for the window that owns it`() {
    val set = ObservedWindows<FakeWindow, FakeCallback>()
    val window = FakeWindow("only")
    val callback = FakeCallback(window)

    assertNull(set.installedFor(window))
    set.install(window, callback)
    assertSame(callback, set.installedFor(window))
    assertTrue(set.remove(window) === callback)
    assertFalse(set.snapshot().contains(window))
  }

  @Test
  fun `a d-pad key from a device whose cross is hat axes is swallowed, not emitted (P2-33)`() {
    val gate = RoutedKeyGate(GamepadKeySequence())

    // The hat already emitted this press; emitting the key as well would step the cursor twice.
    assertEquals(
      RoutedKeyDecision.SWALLOW,
      gate.decide(KeyEvent.KEYCODE_DPAD_RIGHT, GamepadKeyRouter.SCREEN_BOTTOM, true) { true },
    )
    assertEquals(
      RoutedKeyDecision.SWALLOW,
      gate.decide(KeyEvent.KEYCODE_DPAD_UP, GamepadKeyRouter.SCREEN_BOTTOM, true) { true },
    )
  }

  @Test
  fun `a hat device's other keys are still its own`() {
    val gate = RoutedKeyGate(GamepadKeySequence())

    // Only the cross is double-reported: A has no hat equivalent.
    assertEquals(
      RoutedKeyDecision.EMIT_GAMEPAD,
      gate.decide(KeyEvent.KEYCODE_BUTTON_A, GamepadKeyRouter.SCREEN_BOTTOM, true) { true },
    )
    assertEquals(
      RoutedKeyDecision.PASS_THROUGH,
      gate.decide(KeyEvent.KEYCODE_VOLUME_UP, GamepadKeyRouter.SCREEN_BOTTOM, true) { false },
    )
  }

  @Test
  fun `a d-pad key from any other device is emitted as before`() {
    val gate = RoutedKeyGate(GamepadKeySequence())

    assertEquals(
      RoutedKeyDecision.EMIT_GAMEPAD,
      gate.decide(KeyEvent.KEYCODE_DPAD_RIGHT, GamepadKeyRouter.SCREEN_BOTTOM, false) { true },
    )
  }

  @Test
  fun `a released window emits nothing even for a hat device's d-pad key`() {
    val gate = RoutedKeyGate(GamepadKeySequence())
    gate.invalidate()

    assertEquals(
      RoutedKeyDecision.PASS_THROUGH,
      gate.decide(KeyEvent.KEYCODE_DPAD_RIGHT, GamepadKeyRouter.SCREEN_BOTTOM, true) { true },
    )
  }
}
