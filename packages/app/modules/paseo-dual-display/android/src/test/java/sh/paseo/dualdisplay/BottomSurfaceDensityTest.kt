package sh.paseo.dualdisplay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class BottomSurfaceDensityTest {
  @Test
  fun `pins bottom surface density to host density when bottom display reports 320`() {
    assertEquals(369, resolveBottomSurfaceDensityDpi(hostDensityDpi = 369, displayDensityDpi = 320))
    assertEquals(369, resolveBottomSurfaceDensityDpi(hostDensityDpi = 369, displayDensityDpi = 369))
  }

  @Test
  fun `falls back to bottom display density when host density is unavailable`() {
    assertEquals(320, resolveBottomSurfaceDensityDpi(hostDensityDpi = 0, displayDensityDpi = 320))
    assertEquals(320, resolveBottomSurfaceDensityDpi(hostDensityDpi = -1, displayDensityDpi = 320))
  }

  @Test
  fun `320 then 369 display reports mount once at 369 and never remount`() {
    val firstTarget = SurfaceTarget(
      displayId = 4,
      widthPx = 1240,
      heightPx = 1080,
      densityDpi = resolveBottomSurfaceDensityDpi(hostDensityDpi = 369, displayDensityDpi = 320),
    )
    assertEquals(369, firstTarget.densityDpi)
    assertTrue(requiresRemount(current = null, next = firstTarget))

    val secondTarget = SurfaceTarget(
      displayId = 4,
      widthPx = 1240,
      heightPx = 1080,
      densityDpi = resolveBottomSurfaceDensityDpi(hostDensityDpi = 369, displayDensityDpi = 369),
    )
    assertEquals(369, secondTarget.densityDpi)
    assertFalse(requiresRemount(current = firstTarget, next = secondTarget))
    assertFalse(
      shouldWaitForSettledDensity(
        current = firstTarget,
        next = secondTarget,
        pendingSettle = null,
        settleElapsed = false,
      ),
    )
  }

  @Test
  fun `320-only display reports mount once at 369 and stay at 369 across repeat syncs`() {
    val mounted = SurfaceTarget(
      displayId = 4,
      widthPx = 1240,
      heightPx = 1080,
      densityDpi = resolveBottomSurfaceDensityDpi(hostDensityDpi = 369, displayDensityDpi = 320),
    )
    assertEquals(369, mounted.densityDpi)

    val next = SurfaceTarget(
      displayId = 4,
      widthPx = 1240,
      heightPx = 1080,
      densityDpi = resolveBottomSurfaceDensityDpi(hostDensityDpi = 369, displayDensityDpi = 320),
    )
    assertFalse(requiresRemount(current = mounted, next = next))
  }

  @Test
  fun `a genuine host density change still triggers a density-only remount after settle`() {
    val mounted = SurfaceTarget(
      displayId = 4,
      widthPx = 1240,
      heightPx = 1080,
      densityDpi = resolveBottomSurfaceDensityDpi(hostDensityDpi = 369, displayDensityDpi = 320),
    )
    val resized = SurfaceTarget(
      displayId = 4,
      widthPx = 1240,
      heightPx = 1080,
      densityDpi = resolveBottomSurfaceDensityDpi(hostDensityDpi = 420, displayDensityDpi = 320),
    )
    assertEquals(420, resized.densityDpi)
    assertTrue(requiresRemount(current = mounted, next = resized))
    assertTrue(isDensityOnlyChange(mounted, resized))
    assertTrue(
      shouldWaitForSettledDensity(
        current = mounted,
        next = resized,
        pendingSettle = null,
        settleElapsed = false,
      ),
    )
    assertFalse(
      shouldWaitForSettledDensity(
        current = mounted,
        next = resized,
        pendingSettle = resized,
        settleElapsed = true,
      ),
    )
  }
}
