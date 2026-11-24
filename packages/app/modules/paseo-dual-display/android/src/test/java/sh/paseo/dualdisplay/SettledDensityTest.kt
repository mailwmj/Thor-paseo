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
    assertTrue(shouldWaitForSettledDensity(settled, stale, pendingSettle = null, settleElapsed = false))
  }

  @Test
  fun `an unrelated sync before the settle timer fires keeps waiting instead of bypassing debounce`() {
    // P2-59: onActivityResumed right after onActivityStarted (or bottomPanelObserver right after
    // onDisplayChanged) sees the same transient reading before 600ms has elapsed and must keep
    // waiting rather than immediately remounting.
    assertTrue(shouldWaitForSettledDensity(settled, stale, pendingSettle = stale, settleElapsed = false))
  }

  @Test
  fun `seeing the same reading again after the settle timer fires rebuilds instead of waiting forever`() {
    // P2-02 review blocker: without this, a display that keeps reporting the new density queued a
    // settle check every 600ms and never reached mount().
    assertFalse(shouldWaitForSettledDensity(settled, stale, pendingSettle = stale, settleElapsed = true))
  }

  @Test
  fun `a different reading when the settle timer fires waits for the new reading to settle`() {
    val another = settled.copy(densityDpi = 420)
    assertTrue(shouldWaitForSettledDensity(settled, another, pendingSettle = stale, settleElapsed = true))
  }

  @Test
  fun `a transient density that goes back to the mounted one never rebuilds`() {
    // 320 on the first report, 369 a moment later: the second reading matches what is mounted.
    assertFalse(shouldWaitForSettledDensity(settled, settled, pendingSettle = stale, settleElapsed = false))
    assertFalse(shouldWaitForSettledDensity(settled, settled, pendingSettle = stale, settleElapsed = true))
    // ... and with nothing mounted and no change there is nothing to wait for either.
    assertFalse(shouldWaitForSettledDensity(null, settled, pendingSettle = stale, settleElapsed = false))
    assertFalse(shouldWaitForSettledDensity(null, settled, pendingSettle = stale, settleElapsed = true))
  }

  @Test
  fun `a size or display change is acted on immediately, even while a density wait is pending`() {
    assertFalse(
      shouldWaitForSettledDensity(
        settled,
        settled.copy(widthPx = 1000),
        pendingSettle = stale,
        settleElapsed = false,
      ),
    )
    assertFalse(
      shouldWaitForSettledDensity(
        settled,
        settled.copy(displayId = 5),
        pendingSettle = stale,
        settleElapsed = false,
      ),
    )
  }

  @Test
  fun `the wait only ends when the settle timer fires on the remembered density`() {
    // Round 1: first sighting of the new density -> wait, and remember it.
    val first = shouldWaitForSettledDensity(settled, stale, pendingSettle = null, settleElapsed = false)
    val pendingAfterFirst = if (first) stale else null
    // Rapid extra sync before the timer expires -> still waiting.
    val midWindow =
      shouldWaitForSettledDensity(settled, stale, pendingAfterFirst, settleElapsed = false)
    // Round 2 (the deferred timer firing): same reading -> mount now, ending the wait.
    val timerFired =
      shouldWaitForSettledDensity(settled, stale, pendingAfterFirst, settleElapsed = true)
    assertEquals(true, first)
    assertEquals(true, midWindow)
    assertEquals(false, timerFired)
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
