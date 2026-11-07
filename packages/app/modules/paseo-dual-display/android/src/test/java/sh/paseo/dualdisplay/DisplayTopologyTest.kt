package sh.paseo.dualdisplay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class DisplayTopologyTest {
  @Test
  fun `first non-default presentation display becomes the bottom role`() {
    val roles = assignRoles(listOf(0, 4), 0)

    assertEquals(ROLE_TOP, roles[0])
    assertEquals(ROLE_BOTTOM, roles[4])
  }

  @Test
  fun `additional presentation displays are not mount targets`() {
    val roles = assignRoles(listOf(0, 4, 7), 0)

    assertEquals(ROLE_BOTTOM, roles[4])
    assertEquals(ROLE_OTHER, roles[7])
  }

  @Test
  fun `a device without a second screen has no bottom display`() {
    val roles = assignRoles(listOf(0), 0)
    val displays = listOf(info(0, ROLE_TOP, "on"))

    assertEquals(ROLE_TOP, roles[0])
    assertNull(bottomDisplay(displays))
  }

  @Test
  fun `a closed bottom screen is not mounted into`() {
    val displays = listOf(info(0, ROLE_TOP, "on"), info(4, ROLE_BOTTOM, "off"))

    assertNull(bottomDisplay(displays))
  }

  @Test
  fun `an open bottom screen is the mount target`() {
    val displays = listOf(info(0, ROLE_TOP, "on"), info(4, ROLE_BOTTOM, "on"))

    assertEquals(4, bottomDisplay(displays)?.displayId)
  }

  private fun info(displayId: Int, role: String, state: String) = DisplayInfo(
    displayId = displayId,
    name = "Screen-$displayId",
    state = state,
    widthPx = 1240,
    heightPx = 1080,
    densityDpi = 369,
    role = role,
  )
}
