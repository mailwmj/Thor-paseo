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

// THOR(vendor-dual-screen-mode): closing the bottom screen leaves Display.State ON, so we rely on
// this vendor setting (PLAN 2026-11-08 P2-02).
/**
 * Thor's own value for "the bottom panel is switched off", from `Settings.System`.
 *
 * The vendor keeps `Display.State` ON while the panel is dark, so the display state alone cannot
 * answer "is the bottom screen visible" (thor-results/P2-02/final/v2-signal-settings-diff.txt).
 * Reading this setting is the only observable signal; nothing here writes settings.
 */
internal const val BOTTOM_PANEL_MODE_KEY = "dual_screen_display_mode"

/** 1 means the panel is off; 0 or unset means it is on. */
internal fun isBottomPanelClosed(mode: Int): Boolean = mode != 0

/** The bottom screen only counts as visible when its display is on and the panel is not switched off. */
internal fun isBottomVisible(displayStateOn: Boolean, panelClosed: Boolean): Boolean =
  displayStateOn && !panelClosed

/**
 * Whether a lifecycle callback comes from the instance this module follows.
 *
 * An activity that has been replaced by a new instance still delivers `onStart`/`onStop`. Treating
 * those as the host's would hide the new instance's bottom screen (or resurrect the old one's).
 * `tracked` is the instance the module remembers from its last resume; `current` is the platform's
 * own idea of the current activity, used only before the first resume is seen.
 */
internal fun isCurrentHost(candidate: Any?, tracked: Any?, current: Any?): Boolean {
  if (candidate == null) return false
  if (tracked != null) return tracked === candidate
  return current === candidate
}

/**
 * Whether gamepad keys should be routed to JS at all.
 *
 * Only while the second screen is really usable. With the switch on but no visible bottom screen the
 * app must behave like upstream, so the wrapper is not installed and keys keep their own handling
 * (P2-02 review, important 4).
 */
internal fun shouldRouteKeys(
  surfaceVisible: Boolean,
  bottomDisplayOn: Boolean,
  foreground: Boolean,
): Boolean = surfaceVisible && bottomDisplayOn && foreground

/**
 * Which activity class owns the top screen.
 *
 * - the launcher class, when the platform names it;
 * - else the class remembered from the first *resume*: `onActivityStarted` can belong to another
 *   in-process activity, so a start must not pin it (P2-02 review, suggestion 3);
 * - else unknown, and callers must not treat any activity as the host yet.
 */
internal fun resolveHostClass(
  launcherClass: String?,
  rememberedClass: String?,
  candidate: String,
  remember: Boolean,
): String? = when {
  launcherClass != null -> launcherClass
  rememberedClass != null -> rememberedClass
  remember -> candidate
  else -> null
}
