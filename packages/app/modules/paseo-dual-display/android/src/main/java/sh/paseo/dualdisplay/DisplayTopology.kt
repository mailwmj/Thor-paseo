package sh.paseo.dualdisplay

import android.view.Display

internal const val LOG_TAG = "PaseoDual"

internal const val ROLE_TOP = "top"
internal const val ROLE_BOTTOM = "bottom"
internal const val ROLE_OTHER = "other"

internal data class DisplayInfo(
  val displayId: Int,
  val name: String,
  val state: String,
  val widthPx: Int,
  val heightPx: Int,
  val densityDpi: Int,
  val role: String,
) {
  fun toJsMap(): Map<String, Any> = mapOf(
    "displayId" to displayId,
    "name" to name,
    "state" to state,
    "widthPx" to widthPx,
    "heightPx" to heightPx,
    "densityDpi" to densityDpi,
    "role" to role,
  )

  fun logLine(): String =
    "{displayId=$displayId name=$name state=$state ${widthPx}x$heightPx ${densityDpi}dpi role=$role}"
}

/**
 * The Thor exposes the bottom screen as a presentation display. Its id is allocated by the
 * platform, so the role is decided by "first presentation display that is not the default
 * display" rather than by a hardcoded id. Extra presentation displays are reported as `other`
 * and never mounted into.
 */
internal fun assignRoles(displayIds: List<Int>, defaultDisplayId: Int): Map<Int, String> {
  val bottomId = displayIds.firstOrNull { it != defaultDisplayId }
  return displayIds.associateWith { displayId ->
    when {
      displayId == defaultDisplayId -> ROLE_TOP
      displayId == bottomId -> ROLE_BOTTOM
      else -> ROLE_OTHER
    }
  }
}

internal fun displayState(state: Int): String = when (state) {
  Display.STATE_ON -> "on"
  Display.STATE_OFF -> "off"
  else -> "unknown"
}

/** The single bottom screen we mount into. Unknown/extraneous presentation displays never win. */
internal fun bottomDisplay(displays: List<DisplayInfo>): DisplayInfo? =
  displays.firstOrNull { it.role == ROLE_BOTTOM && it.state == "on" }
