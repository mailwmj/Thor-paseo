package sh.paseo.dualdisplay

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
}
