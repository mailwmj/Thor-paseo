package sh.paseo.dualdisplay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SettledDensityTest {
  private val settled = SurfaceTarget(displayId = 4, widthPx = 1240, heightPx = 1080, densityDpi = 369)
  private val stale = settled.copy(densityDpi = 320)

  @Test
  fun `a density-only change waits once for the settled reading`() {
    assertTrue(shouldWaitForSettledDensity(settled, stale, pendingSettle = null))
  }

  @Test
  fun `seeing the same reading again rebuilds instead of waiting forever`() {
    // P2-02 review blocker: without this, a display that keeps reporting the new density queued a
    // settle check every 600ms and never reached mount().
    assertFalse(shouldWaitForSettledDensity(settled, stale, pendingSettle = stale))
  }

  @Test
  fun `a transient density that goes back to the mounted one never rebuilds`() {
    // 320 on the first report, 369 a moment later: the second reading matches what is mounted.
    assertFalse(shouldWaitForSettledDensity(settled, settled, pendingSettle = stale))
    // ... and with nothing mounted and no change there is nothing to wait for either.
    assertFalse(shouldWaitForSettledDensity(null, settled, pendingSettle = stale))
  }

  @Test
  fun `a size or display change is acted on immediately, even while a density wait is pending`() {
    assertFalse(
      shouldWaitForSettledDensity(settled, settled.copy(widthPx = 1000), pendingSettle = stale),
    )
    assertFalse(
      shouldWaitForSettledDensity(settled, settled.copy(displayId = 5), pendingSettle = stale),
    )
  }

  @Test
  fun `the wait only covers density, so two waits in a row end with a mount`() {
    // Round 1: first sighting of the new density -> wait, and remember it.
    val first = shouldWaitForSettledDensity(settled, stale, pendingSettle = null)
    val pendingAfterFirst = if (first) stale else null
    // Round 2 (the deferred re-check): same reading -> mount now, which is what ends the loop.
    val second = shouldWaitForSettledDensity(settled, stale, pendingAfterFirst)
    assertEquals(true, first)
    assertEquals(false, second)
  }
}

class CurrentHostTest {
  private class FakeActivity(val name: String) {
    override fun toString(): String = name
  }

  @Test
  fun `a replaced instance is not the host even though its stop arrives later`() {
    // P2-02 review important 2: the old activity's onStop came after the new instance resumed and
    // must not hide the new host's bottom screen.
    val old = FakeActivity("old")
    val new = FakeActivity("new")

    assertFalse(isCurrentHost(old, tracked = new, current = new))
    assertTrue(isCurrentHost(new, tracked = new, current = new))
  }

  @Test
  fun `the tracked instance wins over the platform's current activity`() {
    // While a picker activity is on top, the platform reports it as current; the host is still the
    // instance this module mounted on, so the picker's stop must not touch the bottom screen.
    val host = FakeActivity("host")
    val picker = FakeActivity("picker")

    assertTrue(isCurrentHost(host, tracked = host, current = picker))
    assertFalse(isCurrentHost(picker, tracked = host, current = picker))
  }

  @Test
  fun `before the first resume the platform's current activity decides`() {
    val coldStart = FakeActivity("cold")

    assertTrue(isCurrentHost(coldStart, tracked = null, current = coldStart))
    assertFalse(isCurrentHost(FakeActivity("other"), tracked = null, current = coldStart))
    assertFalse(isCurrentHost(null, tracked = null, current = coldStart))
  }
}
