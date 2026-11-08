package sh.paseo.dualdisplay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RequiresRemountTest {
  private val thor = SurfaceTarget(displayId = 4, widthPx = 1240, heightPx = 1080, densityDpi = 369)

  @Test
  fun `nothing mounted means the surface has to be built`() {
    assertTrue(requiresRemount(current = null, next = thor))
  }

  @Test
  fun `the same display, size and density keeps the mounted surface`() {
    assertFalse(requiresRemount(current = thor, next = thor.copy()))
  }

  @Test
  fun `another display id mounts a new surface`() {
    // The bottom display id is allocated by the platform (see DisplayTopology), so it can change
    // between cover states without any size change.
    assertTrue(requiresRemount(current = thor, next = thor.copy(displayId = 5)))
  }

  @Test
  fun `a size or density change mounts a new surface`() {
    assertTrue(requiresRemount(current = thor, next = thor.copy(widthPx = 1000)))
    assertTrue(requiresRemount(current = thor, next = thor.copy(heightPx = 900)))
    assertTrue(requiresRemount(current = thor, next = thor.copy(densityDpi = 320)))
  }

  @Test
  fun `the mounted target is the one the display reports, not a stale copy`() {
    // The host stores what it built for and compares against a freshly described display; a target
    // that was only captured once would keep the first geometry forever.
    val first = thor
    val second = thor.copy(displayId = 6, widthPx = 1080, heightPx = 1240)

    assertTrue(requiresRemount(current = first, next = second))
    assertFalse(requiresRemount(current = second, next = second.copy()))
    assertEquals(1080, second.widthPx)
  }

  @Test
  fun `a density-only change is a settled-reading case, not an immediate remount`() {
    // Right after the bottom display turns on it reports 320dpi and then 369dpi; remounting on the
    // first reading rebuilt the surface on every lid cycle.
    assertTrue(isDensityOnlyChange(thor, thor.copy(densityDpi = 320)))
    assertFalse(isDensityOnlyChange(thor, thor.copy()))
    assertFalse(isDensityOnlyChange(thor, thor.copy(widthPx = 1000)))
    assertFalse(isDensityOnlyChange(thor, thor.copy(displayId = 5)))
  }
}
