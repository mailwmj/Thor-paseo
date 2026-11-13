package sh.paseo.dualdisplay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

class KeyRoutingGateTest {
  private class FakeWindow(val name: String) {
    override fun toString(): String = name
  }

  @Test
  fun `keys are routed only while the bottom window is actually visible`() {
    // P2-02 review, important 4: a suspended window keeps its surface but must not swallow keys.
    assertTrue(shouldRouteKeys(surfaceVisible = true, bottomDisplayOn = true, foreground = true))
    assertFalse(shouldRouteKeys(surfaceVisible = false, bottomDisplayOn = true, foreground = true))
    assertFalse(shouldRouteKeys(surfaceVisible = true, bottomDisplayOn = false, foreground = true))
    assertFalse(shouldRouteKeys(surfaceVisible = true, bottomDisplayOn = true, foreground = false))
  }

  @Test
  fun `leaving dual mode releases the wrapper instead of leaving it installed`() {
    val observed = mutableListOf<FakeWindow>()
    val released = mutableListOf<FakeWindow>()
    val gate = KeyRoutingGate<FakeWindow>(
      observe = { observed.add(it) },
      release = { released.add(it) },
    )
    val window = FakeWindow("top")

    gate.update(enabled = true, target = window)
    assertEquals(listOf(window), observed)
    assertTrue(gate.isRouting)

    gate.update(enabled = false, target = null)
    assertEquals(listOf(window), released)
    assertFalse(gate.isRouting)

    // Coming back installs it again; a second "off" does not release twice.
    gate.update(enabled = true, target = window)
    assertEquals(2, observed.size)
    gate.update(enabled = false, target = null)
    gate.update(enabled = false, target = null)
    assertEquals(2, released.size)
  }

  @Test
  fun `a replaced activity releases the old window before wrapping the new one`() {
    // P2-02 review, important 2: the old activity may still be alive (its stop has not arrived), and
    // the gate used to keep its window wrapped while the new one went unobserved.
    val observed = mutableListOf<FakeWindow>()
    val released = mutableListOf<FakeWindow>()
    val gate = KeyRoutingGate<FakeWindow>(
      observe = { observed.add(it) },
      release = { released.add(it) },
    )
    val oldWindow = FakeWindow("old")
    val newWindow = FakeWindow("new")

    gate.update(enabled = true, target = oldWindow)
    gate.update(enabled = true, target = newWindow)

    assertEquals(listOf(oldWindow), released)
    assertEquals(listOf(oldWindow, newWindow), observed)
    assertSame(newWindow, gate.installedWindow)

    // Leaving dual mode releases what is installed now, not what was installed first.
    gate.update(enabled = false, target = null)
    assertEquals(listOf(oldWindow, newWindow), released)
    assertNull(gate.installedWindow)
  }

  @Test
  fun `a repeated on for the same window is not a second install`() {
    var installs = 0
    val gate = KeyRoutingGate<FakeWindow>(observe = { installs += 1 }, release = {})
    val window = FakeWindow("top")

    gate.update(enabled = true, target = window)
    gate.update(enabled = true, target = window)

    // Installing twice would stack wrappers on the same window.
    assertEquals(1, installs)
  }
}

class HostClassTest {
  @Test
  fun `the launcher class decides when the platform knows it`() {
    assertEquals(
      "sh.paseo.MainActivity",
      resolveHostClass("sh.paseo.MainActivity", null, "picker.PickActivity", remember = false),
    )
  }

  @Test
  fun `without a launcher class nothing is a host until something resumes`() {
    assertNull(resolveHostClass(null, null, "sh.paseo.MainActivity", remember = false))
    assertEquals(
      "sh.paseo.MainActivity",
      resolveHostClass(null, null, "sh.paseo.MainActivity", remember = true),
    )
  }

  @Test
  fun `a start does not pin the host class, only a resume does`() {
    // P2-02 review, suggestion 3: onActivityStarted can belong to another in-process activity, so an
    // unknown host must stay unknown until something actually resumes.
    val fromStart = resolveHostClass(
      launcherClass = null,
      rememberedClass = null,
      candidate = "picker.PickActivity",
      remember = false,
    )
    assertNull(fromStart)

    val fromResume = resolveHostClass(
      launcherClass = null,
      rememberedClass = null,
      candidate = "sh.paseo.MainActivity",
      remember = true,
    )
    assertEquals("sh.paseo.MainActivity", fromResume)
  }

  @Test
  fun `a remembered host wins over whatever activity is being inspected`() {
    assertEquals(
      "sh.paseo.MainActivity",
      resolveHostClass("sh.paseo.MainActivity", "other", "picker.PickActivity", remember = true),
    )
    assertEquals(
      "sh.paseo.MainActivity",
      resolveHostClass(null, "sh.paseo.MainActivity", "picker.PickActivity", remember = false),
    )
  }
}
