package sh.paseo.dualdisplay

import android.app.Activity
import android.app.Application
import android.content.Context
import android.content.Intent
import android.hardware.display.DisplayManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.Display
import android.view.InputDevice
import android.view.inputmethod.InputMethodManager
import android.view.KeyEvent
import android.view.Surface
import android.view.WindowManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.lang.ref.WeakReference

class PaseoDualDisplayModule : Module(), DisplayManager.DisplayListener {
  private var displayManager: DisplayManager? = null
  private var enabled = false
  private val mainHandler = Handler(Looper.getMainLooper())
  private var activityRef: WeakReference<Activity>? = null
  private var host: BottomScreenHost? = null
  private val keyRouter = GamepadKeyRouter(::publishKey)

  override fun definition() = ModuleDefinition {
    Name("PaseoDualDisplay")
    Events("onDisplaysChanged", "onGamepadKey", "onBottomSurfaceState", "onFocusChanged")
    // JS module methods run on the JS thread; every window and view touch has to happen on main.
    Function("enable") { onMain { enable() } }
    Function("getDisplays") { displays().map { it.toJsMap() } }
    Function("setBottomFocusable") { focusable: Boolean -> onMain { setBottomFocusable(focusable) } }
    OnCreate { registerActivityCallbacks() }
    OnDestroy {
      disable()
      unregisterActivityCallbacks()
    }
  }

  override fun onDisplayAdded(displayId: Int) = displayChanged("added $displayId")

  override fun onDisplayRemoved(displayId: Int) = displayChanged("removed $displayId")

  // Closing and reopening the Thor's bottom screen only changes the display state; the display
  // itself is never removed, which is why state changes have to be observed separately.
  override fun onDisplayChanged(displayId: Int) = displayChanged("changed $displayId")

  /**
   * Activity lifecycle comes from application callbacks rather than the React activity listener:
   * the listener is created with the activity and misses the very resume that precedes JS start,
   * and the presentation outlives its activity unless it is torn down here.
   */
  private val activityCallbacks = object : Application.ActivityLifecycleCallbacks {
    override fun onActivityResumed(activity: Activity) = onMain {
      activityRef = WeakReference(activity)
      keyRouter.observe(activity.window, "top")
      Log.i(LOG_TAG, "activity resumed ${activity.javaClass.simpleName} ${focusSnapshot()}")
      sync("activity-resumed")
    }

    override fun onActivityDestroyed(activity: Activity) = onMain {
      val current = currentActivity()
      if (current != null && current !== activity) return@onMain
      Log.i(LOG_TAG, "activity destroyed ${activity.javaClass.simpleName}")
      keyRouter.release(activity.window)
      host?.releaseAll("activity-destroyed")
      host = null
      activityRef = null
    }

    override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) = Unit
    override fun onActivityStarted(activity: Activity) = Unit
    override fun onActivityPaused(activity: Activity) = Unit
    override fun onActivityStopped(activity: Activity) = Unit
    override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit
  }

  private var callbacksRegistered = false

  private fun registerActivityCallbacks() {
    if (callbacksRegistered) return
    val application = appContext.reactContext?.applicationContext as? Application ?: return
    application.registerActivityLifecycleCallbacks(activityCallbacks)
    callbacksRegistered = true
    appContext.currentActivity?.let { activityRef = WeakReference(it) }
  }

  private fun unregisterActivityCallbacks() {
    if (!callbacksRegistered) return
    val application = appContext.reactContext?.applicationContext as? Application
    application?.unregisterActivityLifecycleCallbacks(activityCallbacks)
    callbacksRegistered = false
  }

  private fun enable() {
    if (enabled) return
    val manager = manager() ?: run {
      Log.w(LOG_TAG, "displays unavailable: no DisplayManager")
      return
    }
    enabled = true
    manager.registerDisplayListener(this, mainHandler)
    publishDisplays("enabled")
    sync("enabled")
  }

  private fun disable() {
    if (!enabled) return
    enabled = false
    displayManager?.unregisterDisplayListener(this)
    keyRouter.releaseAll()
    host?.releaseAll("module-destroyed")
    host = null
  }

  private fun displayChanged(reason: String) = onMain {
    publishDisplays(reason)
    sync(reason)
  }

  /** Mounts or unmounts the bottom surface so it matches the current displays and activity. */
  private fun sync(reason: String) {
    if (!enabled) return
    val activity = currentActivity() ?: return
    if (activity.isFinishing || activity.isDestroyed) return
    // enable() runs after the activity resumed, so the lifecycle listener has already fired and
    // the window has to be wrapped here too. observe() is idempotent.
    keyRouter.observe(activity.window, "top")
    val bottom = presentationDisplays().firstOrNull {
      it.first.role == ROLE_BOTTOM && it.first.state == "on"
    }
    if (bottom == null) {
      host?.unmount("bottom-off reason=$reason")
      return
    }
    val (info, display) = bottom
    hostFor(activity).mount(
      BottomDisplayInfo(
        display = display,
        displayId = info.displayId,
        widthPx = info.widthPx,
        heightPx = info.heightPx,
        densityDpi = info.densityDpi,
      ),
    )
  }

  private fun hostFor(activity: Activity): BottomScreenHost {
    val existing = host
    if (existing != null && existing.isFor(activity)) return existing
    existing?.releaseAll("activity-changed")
    val created = BottomScreenHost(
      activity = activity,
      publishState = { mounted, stateReason, displayId ->
        sendEvent(
          "onBottomSurfaceState",
          mapOf(
            "state" to if (mounted) "mounted" else "unmounted",
            "reason" to stateReason,
            "displayId" to displayId,
          ),
        )
      },
      onWindowCreated = { window -> keyRouter.observe(window, "bottom") },
      onWindowDestroyed = { window -> keyRouter.release(window) },
    )
    host = created
    return created
  }

  /**
   * Makes the bottom window focusable only while its input is being edited, so the IME opens on the
   * bottom screen. Outside that window the presentation stays NOT_FOCUSABLE and hardware keys keep
   * reaching the top activity, as DraStic/Azahar/melonDS do on this device.
   */
  private fun setBottomFocusable(focusable: Boolean) {
    val active = host ?: run {
      Log.i(LOG_TAG, "focus ignored bottomFocusable=$focusable reason=no-bottom-window")
      return
    }
    if (active.bottomWindow == null) {
      Log.i(LOG_TAG, "focus ignored bottomFocusable=$focusable reason=no-bottom-window")
      return
    }
    val activityWindow = currentActivity()?.window
    if (focusable) {
      // The IME only accepts a client on the display that currently owns input focus. The activity
      // window holds that slot, so it steps aside for the duration of typing.
      activityWindow?.addFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE)
      // Window focus cannot be moved in place on this device: clearing NOT_FOCUSABLE relayouts the
      // presentation but the IME still refuses because the client display is not the top focused
      // display. Recreating the window focusable is what makes the IME accept it.
      active.remount(focusable = true, reason = "input-mode")
      mainHandler.postDelayed({ active.bottomWindow?.let { showBottomIme(it) } }, 400)
    } else {
      active.remount(focusable = false, reason = "input-done")
      activityWindow?.clearFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE)
      restoreTopFocus()
    }
    Log.i(LOG_TAG, "focus bottomFocusable=$focusable ${focusSnapshot()}")
    sendEvent(
      "onFocusChanged",
      mapOf("topFocusedDisplayId" to null, "bottomFocusable" to focusable),
    )
  }

  private fun showBottomIme(window: android.view.Window) {
    val decor = window.decorView
    val target = decor.findFocus() ?: decor
    // Gboard falls back to its fullscreen extract editor in landscape. `disableFullscreenUI` only
    // sets IME_FLAG_NO_FULLSCREEN, so the no-extract flag is added here.
    if (target is android.widget.EditText) {
      target.imeOptions = target.imeOptions or android.view.inputmethod.EditorInfo.IME_FLAG_NO_EXTRACT_UI
    }
    val manager = decor.context.getSystemService(InputMethodManager::class.java)
    manager?.restartInput(target)
    val shown = manager?.showSoftInput(target, InputMethodManager.SHOW_IMPLICIT) == true
    Log.i(
      LOG_TAG,
      "focus bottomIme shown=$shown windowFocused=${decor.hasWindowFocus()} field=${target.javaClass.simpleName}",
    )
  }

  private fun restoreTopFocus() {
    val activity = currentActivity() ?: return
    activity.window?.decorView?.requestFocus()
    mainHandler.postDelayed(
      {
        if (activity.isFinishing || activity.isDestroyed) return@postDelayed
        val focused = activity.window?.decorView?.hasWindowFocus() == true
        Log.i(LOG_TAG, "focus restore attempt=requestFocus ok=$focused ${focusSnapshot()}")
        if (!focused) reorderToFront(activity, "after-requestFocus")
      },
      300,
    )
  }

  private fun reorderToFront(activity: Activity, reason: String) {
    val intent = activity.intent ?: return
    intent.addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
    activity.startActivity(intent)
    Log.i(LOG_TAG, "focus restore attempt=reorderToFront reason=$reason")
  }

  private fun focusSnapshot(): String =
    "topWindowFocused=${currentActivity()?.window?.decorView?.hasWindowFocus()}"

  private fun publishKey(event: KeyEvent, screen: String) {
    val deviceName = InputDevice.getDevice(event.deviceId)?.name ?: "unknown"
    val action = if (event.action == KeyEvent.ACTION_UP) "up" else "down"
    val keyName = GamepadKeys.keyName(event.keyCode)
    Log.i(LOG_TAG, "key $keyName action=$action window=$screen device=$deviceName repeat=${event.repeatCount}")
    sendEvent(
      "onGamepadKey",
      mapOf(
        "keyCode" to event.keyCode,
        "keyName" to keyName,
        "action" to action,
        "repeatCount" to event.repeatCount,
        "window" to screen,
        "deviceName" to deviceName,
      ),
    )
  }

  private inline fun onMain(crossinline block: () -> Unit) {
    if (Looper.myLooper() == Looper.getMainLooper()) block() else mainHandler.post { block() }
  }

  private fun manager(): DisplayManager? {
    displayManager?.let { return it }
    val context = appContext.reactContext ?: return null
    val manager = context.getSystemService(DisplayManager::class.java) ?: return null
    displayManager = manager
    return manager
  }

  // The module is created while the activity is starting, so the lifecycle listener may not have
  // reported the activity yet when JS calls enable().
  private fun currentActivity(): Activity? {
    activityRef?.get()?.let { return it }
    return appContext.currentActivity?.also { activityRef = WeakReference(it) }
  }

  private fun publishDisplays(reason: String) {
    val displays = displays()
    Log.i(
      LOG_TAG,
      "displays reason=$reason count=${displays.size} ${displays.joinToString(" ") { it.logLine() }}",
    )
    sendEvent("onDisplaysChanged", mapOf("displays" to displays.map { it.toJsMap() }))
  }

  private fun displays(): List<DisplayInfo> = presentationDisplays().map { it.first }

  private fun presentationDisplays(): List<Pair<DisplayInfo, Display>> {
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
    return ordered.values.map { display ->
      describe(context, display, roles[display.displayId] ?: ROLE_OTHER) to display
    }
  }

  private fun describe(context: Context, display: Display, role: String): DisplayInfo {
    val displayContext = context.createDisplayContext(display)
    // Physical mode plus rotation: the screens are rotated, and the JS tree has to lay out in the
    // rotated size. maximumWindowMetrics returns the top screen's bounds for the bottom display,
    // so it is only logged as evidence.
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
