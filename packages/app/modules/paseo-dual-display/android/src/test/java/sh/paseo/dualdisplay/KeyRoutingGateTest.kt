package sh.paseo.dualdisplay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class KeyRoutingGateTest {
  @Test
  fun `keys are routed only while the second screen is usable`() {
    // P2-02 review, important 4: the wrapper consumes gamepad keys, so a single-screen app must not
    // have one installed.
    assertTrue(shouldRouteKeys(surfaceMounted = true, bottomDisplayOn = true, foreground = true))
    assertFalse(shouldRouteKeys(surfaceMounted = false, bottomDisplayOn = true, foreground = true))
    assertFalse(shouldRouteKeys(surfaceMounted = true, bottomDisplayOn = false, foreground = true))
    assertFalse(shouldRouteKeys(surfaceMounted = true, bottomDisplayOn = true, foreground = false))
  }

  @Test
  fun `leaving dual mode releases the wrapper instead of leaving it installed`() {
    var installed = 0
    var released = 0
    val gate = KeyRoutingGate(observe = { installed += 1 }, release = { released += 1 })

    gate.update(true)
    assertEquals(1, installed)
    assertEquals(0, released)

    gate.update(false)
    assertEquals(1, released)
    assertFalse(gate.isRouting)

    // Coming back installs it again; a second "off" does not release twice.
    gate.update(true)
    assertEquals(2, installed)
    gate.update(false)
    gate.update(false)
    assertEquals(2, released)
  }

  @Test
  fun `a repeated on is not a second install`() {
    var installed = 0
    val gate = KeyRoutingGate(observe = { installed += 1 }, release = {})

    gate.update(true)
    gate.update(true)

    // Installing twice would stack wrappers on the same window.
    assertEquals(1, installed)
    assertTrue(gate.isRouting)
  }
}

class HostClassTest {
  @Test
  fun `the launcher class decides when the platform knows it`() {
    assertEquals("sh.paseo.MainActivity", resolveHostClass("sh.paseo.MainActivity", "other.Picker"))
  }

  @Test
  fun `without a launcher class the first resumed one becomes the host`() {
    assertEquals("sh.paseo.MainActivity", resolveHostClass(null, "sh.paseo.MainActivity"))
    assertNull(resolveHostClass(null, null))
  }
}
