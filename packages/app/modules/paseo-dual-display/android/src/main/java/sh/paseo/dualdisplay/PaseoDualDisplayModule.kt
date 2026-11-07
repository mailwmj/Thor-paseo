package sh.paseo.dualdisplay

import android.content.Context
import android.hardware.display.DisplayManager
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.Display
import android.view.Surface
import android.view.WindowManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class PaseoDualDisplayModule : Module(), DisplayManager.DisplayListener {
  private var displayManager: DisplayManager? = null
  private var enabled = false
  private val mainHandler = Handler(Looper.getMainLooper())

  override fun definition() = ModuleDefinition {
    Name("PaseoDualDisplay")
    Events("onDisplaysChanged", "onGamepadKey", "onBottomSurfaceState", "onFocusChanged")
    Function("enable") { enable() }
    Function("getDisplays") { displays().map { it.toJsMap() } }
    Function("setBottomFocusable") { _: Boolean -> }
    OnDestroy { disable() }
  }

  override fun onDisplayAdded(displayId: Int) = publishDisplays("added $displayId")

  override fun onDisplayRemoved(displayId: Int) = publishDisplays("removed $displayId")

  // Closing and reopening the Thor's bottom screen only changes the display state; the display
  // itself is never removed, which is why state changes have to be observed separately.
  override fun onDisplayChanged(displayId: Int) = publishDisplays("changed $displayId")

  private fun enable() {
    if (enabled) return
    val manager = manager() ?: run {
      Log.w(LOG_TAG, "displays unavailable: no DisplayManager")
      return
    }
    enabled = true
    manager.registerDisplayListener(this, mainHandler)
    publishDisplays("enabled")
  }

  private fun disable() {
    if (!enabled) return
    enabled = false
    displayManager?.unregisterDisplayListener(this)
  }

  private fun manager(): DisplayManager? {
    displayManager?.let { return it }
    val context = appContext.reactContext ?: return null
    val manager = context.getSystemService(DisplayManager::class.java) ?: return null
    displayManager = manager
    return manager
  }

  private fun publishDisplays(reason: String) {
    val displays = displays()
    Log.i(LOG_TAG, "displays reason=$reason count=${displays.size} ${displays.joinToString(" ") { it.logLine() }}")
    sendEvent("onDisplaysChanged", mapOf("displays" to displays.map { it.toJsMap() }))
  }

  private fun displays(): List<DisplayInfo> {
    val manager = manager() ?: return emptyList()
    val context = appContext.reactContext ?: return emptyList()
    val defaultDisplayId = Display.DEFAULT_DISPLAY
    val presentationDisplays = manager.getDisplays(DisplayManager.DISPLAY_CATEGORY_PRESENTATION)
    // The default display is not guaranteed to be in the presentation category, and the top
    // screen still has to be reported, so add it when missing.
    val ordered = LinkedHashMap<Int, Display>()
    presentationDisplays.forEach { ordered[it.displayId] = it }
    manager.getDisplay(defaultDisplayId)?.let { ordered.getOrPut(defaultDisplayId) { it } }

    val roles = assignRoles(ordered.keys.toList(), defaultDisplayId)
    return ordered.values.map { display -> describe(context, display, roles[display.displayId] ?: ROLE_OTHER) }
  }

  private fun describe(context: Context, display: Display, role: String): DisplayInfo {
    val displayContext = context.createDisplayContext(display)
    // Window bounds and the physical mode: the screens are rotated, and the JS tree has to lay out
    // in the rotated size. The bound values are logged so a wrong guess is visible in logcat.
    val bounds = displayContext.getSystemService(WindowManager::class.java)?.maximumWindowMetrics?.bounds
    val mode = display.mode
    val swapped = display.rotation == Surface.ROTATION_90 || display.rotation == Surface.ROTATION_270
    val widthPx = if (swapped) mode.physicalHeight else mode.physicalWidth
    val heightPx = if (swapped) mode.physicalWidth else mode.physicalHeight
    Log.i(
      LOG_TAG,
      "display id=${display.displayId} mode=${mode.physicalWidth}x${mode.physicalHeight} " +
        "rotation=${display.rotation} bounds=${bounds?.width()}x${bounds?.height()}",
    )
    return DisplayInfo(
      displayId = display.displayId,
      name = display.name,
      state = displayState(display.state),
      widthPx = widthPx,
      heightPx = heightPx,
      densityDpi = displayContext.resources.displayMetrics.densityDpi,
      role = role,
    )
  }
}
