package sh.paseo.dualdisplay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class BottomPanelStateTest {
  @Test
  fun `the vendor value 1 means the panel is switched off`() {
    // Thor writes dual_screen_display_mode=1 when the bottom panel goes dark and 0 when it comes
    // back (thor-results/P2-02/final/v2-signal-settings-diff.txt).
    assertTrue(isBottomPanelClosed(1))
    assertFalse(isBottomPanelClosed(0))
    // Unset reads as 0, which has to mean "on": a device without the setting must not lose the
    // bottom screen.
    assertFalse(isBottomPanelClosed(0))
  }

  @Test
  fun `the bottom screen is visible only when the display is on and the panel is not off`() {
    // The display state alone is not enough: closing the panel keeps Display.State ON.
    assertTrue(isBottomVisible(displayStateOn = true, panelClosed = false))
    assertFalse(isBottomVisible(displayStateOn = true, panelClosed = true))
    // The lid turns both displays off, which is a separate path.
    assertFalse(isBottomVisible(displayStateOn = false, panelClosed = false))
    assertFalse(isBottomVisible(displayStateOn = false, panelClosed = true))
  }

  @Test
  fun `an IME reading from a window that is gone never enters the cache`() {
    // P2-02 review, important 3: a stale reading must not be baked into the next snapshot.
    val cache = ImeInsetCache()
    assertTrue(cache.accept(generation = 1, bottomPx = 603, densityDpi = 369, currentGeneration = 1))
    assertEquals(603, cache.bottomPx)

    // The window was released; a late callback from its probe still carries epoch 1, and a stale
    // reading must leave the cache alone rather than overwrite it.
    assertFalse(cache.accept(generation = 1, bottomPx = 999, densityDpi = 369, currentGeneration = 2))
    assertEquals(603, cache.bottomPx)
    assertEquals(1, cache.generation)

    // The release publishes its reset under the new epoch, which is what clears the value.
    assertTrue(cache.accept(generation = 2, bottomPx = 0, densityDpi = 369, currentGeneration = 2))
    assertEquals(0, cache.bottomPx)
    assertEquals(2, cache.generation)

    // A second late callback is still rejected and cannot bring the height back.
    assertFalse(cache.accept(generation = 1, bottomPx = 603, densityDpi = 369, currentGeneration = 2))
    assertEquals(0, cache.bottomPx)
  }
}
