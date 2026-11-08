package sh.paseo.dualdisplay

import android.app.Activity
import android.app.Application
import android.content.Context
import android.hardware.display.DisplayManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.Display
import android.view.InputDevice
import android.view.KeyEvent
import android.view.Surface
import android.view.WindowManager
import androidx.activity.ComponentActivity
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.lang.ref.WeakReference

class PaseoDualDisplayModule : Module(), DisplayManager.DisplayListener {
  private var displayManager: DisplayManager? = null
  private var enabled = false
  private var activityResumed = false
  private val mainHandler = Handler(Looper.getMainLooper())
  private var activityRef: WeakReference<Activity>? = null
  private var application: Application? = null
  private var resolvedMainActivityClassName: String? = null
  private var mainActivityResolved = false
  private var host: BottomScreenHost? = null
  /**
   * Surface epoch. It increases on every mount, remount and release, so JS can tell a payload that
   * describes the window in front of the user from one a window that no longer exists produced.
   */
  private var surfaceEpoch = 0
  private val keyRouter = GamepadKeyRouter(::publishKey, ::dispatchBackToTop)

  override fun definition() = ModuleDefinition {
    Name("PaseoDualDisplay")
    Events("onDisplaysChanged", "onGamepadKey", "onBottomSurfaceState", "onBottomImeInset")
    // JS module methods run on the JS thread; every window and view touch has to happen on main.
    Function("enable") { onMain { enable() } }
    Function("getDisplays") { displays().map { it.toJsMap() } }
    // Nothing is registered on creation: the build switch lives in JS, so the activity callbacks,
    // the display listener and the window key wrappers start only when JS calls enable(). That is
    // what keeps an ordinary build free of PaseoDual logging and of key interception.
    //
    // Teardown runs on main like everything else that touches windows and views; `disable()` is the
    // single place that unregisters, so the module cannot leave a callback behind.
    OnDestroy { onMain { disable() } }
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
      if (!isMainActivity(activity)) return@onMain
      activityRef = WeakReference(activity)
      activityResumed = true
      keyRouter.observe(activity.window, GamepadKeyRouter.SCREEN_TOP)
      Log.i(LOG_TAG, "activity resumed ${activity.javaClass.simpleName} ${focusSnapshot()}")
      sync("activity-resumed")
    }

    override fun onActivityDestroyed(activity: Activity) = onMain {
      // The destroyed activity's own window is released whether or not it is still the current one:
      // skipping that case is what left the previous activity's window wrapped and referenced.
      keyRouter.release(activity.window)
      if (currentActivity() !== activity) {
        Log.i(
          LOG_TAG,
          "activity destroyed ${activity.javaClass.simpleName} current=false observed=${keyRouter.observedCount}",
        )
        return@onMain
      }
      Log.i(
        LOG_TAG,
        "activity destroyed ${activity.javaClass.simpleName} current=true observed=${keyRouter.observedCount}",
      )
      activityResumed = false
      host?.releaseAll("activity-destroyed")
      host = null
      activityRef = null
    }

    override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) = Unit
    override fun onActivityStarted(activity: Activity) = Unit
    // The bottom surface is not torn down here on purpose: it outlives a pause, and recycling it on
    // every HOME would restart the React surface for no input-related reason.
    override fun onActivityPaused(activity: Activity) = onMain {
      if (currentActivity() === activity) activityResumed = false
    }
    override fun onActivityStopped(activity: Activity) = Unit
    override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit
  }

  /**
   * Only the app's own main activity owns the top screen. The process also hosts picker and
   * permission activities; wrapping their windows would route their keys into the dual-screen router
   * and keep a reference to them after they finish.
   */
  private fun isMainActivity(activity: Activity): Boolean {
    val main = mainActivityClassName()
    if (main == null) return true
    return activity.javaClass.name == main
  }

  private fun mainActivityClassName(): String? {
    if (mainActivityResolved) return resolvedMainActivityClassName
    mainActivityResolved = true
    val context = appContext.reactContext ?: run {
      mainActivityResolved = false
      return null
    }
    val name =
      context.packageManager.getLaunchIntentForPackage(context.packageName)?.component?.className
    if (name == null) {
      Log.w(LOG_TAG, "main activity unresolved: every activity is observed")
    } else {
      Log.i(LOG_TAG, "main activity resolved name=$name")
    }
    resolvedMainActivityClassName = name
    return name
  }

  private var callbacksRegistered = false

  private fun registerActivityCallbacks() {
    if (callbacksRegistered) return
    val application = appContext.reactContext?.applicationContext as? Application ?: return
    application.registerActivityLifecycleCallbacks(activityCallbacks)
    this.application = application
    callbacksRegistered = true
    appContext.currentActivity?.let {
      activityRef = WeakReference(it)
      activityResumed = !it.isFinishing && !it.isDestroyed
    }
  }

  private fun unregisterActivityCallbacks() {
    if (!callbacksRegistered) return
    application?.unregisterActivityLifecycleCallbacks(activityCallbacks)
    application = null
    callbacksRegistered = false
  }

  private fun enable() {
    if (enabled) return
    val manager = manager() ?: run {
      Log.w(LOG_TAG, "displays unavailable: no DisplayManager")
      return
    }
    enabled = true
    registerActivityCallbacks()
    manager.registerDisplayListener(this, mainHandler)
    publishDisplays("enabled")
    sync("enabled")
  }

  private fun disable() {
    if (!enabled) return
    enabled = false
    activityResumed = false
    displayManager?.unregisterDisplayListener(this)
    // Unregistering from the same place that registered is what makes "module destroyed" leave no
    // lifecycle callback behind, whichever thread the module happens to be destroyed on.
    unregisterActivityCallbacks()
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
    if (!enabled || !activityResumed) return
    val activity = currentActivity() ?: return
    if (activity.isFinishing || activity.isDestroyed) return
    if (!isMainActivity(activity)) return
    // enable() runs after the activity resumed, so the lifecycle listener has already fired and
    // the window has to be wrapped here too. observe() is idempotent.
    keyRouter.observe(activity.window, GamepadKeyRouter.SCREEN_TOP)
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
      nextGeneration = { ++surfaceEpoch },
      publishSurfaceMetrics = { metrics ->
        sendEvent(
          "onBottomSurfaceMetrics",
          mapOf(
            "generation" to metrics.generation,
            "widthPx" to metrics.widthPx,
            "heightPx" to metrics.heightPx,
            "densityDpi" to metrics.densityDpi,
          ),
        )
      },
      publishImeInset = { bottomPx, densityDpi ->
        sendEvent(
          "onBottomImeInset",
          mapOf("bottomPx" to bottomPx, "densityDpi" to densityDpi),
        )
      },
      onWindowCreated = { window -> keyRouter.observe(window, GamepadKeyRouter.SCREEN_BOTTOM) },
      onWindowDestroyed = { window -> keyRouter.release(window) },
    )
    host = created
    return created
  }

  /**
   * The bottom window is focusable from creation, so BACK reaches this window instead of the
   * activity. Handing it to the activity's dispatcher keeps one back behaviour on both screens.
   */
  private fun dispatchBackToTop(): Boolean {
    val activity = currentActivity() as? ComponentActivity ?: run {
      Log.i(LOG_TAG, "back ignored reason=no-component-activity")
      return false
    }
    if (activity.isFinishing || activity.isDestroyed) {
      Log.i(LOG_TAG, "back ignored reason=activity-unavailable finishing=${activity.isFinishing} destroyed=${activity.isDestroyed}")
      return false
    }
    Log.i(LOG_TAG, "back forwarded from bottom ${focusSnapshot()}")
    activity.onBackPressedDispatcher.onBackPressed()
    return true
  }

  private fun focusSnapshot(): String =
    "topWindowFocused=${currentActivity()?.window?.decorView?.hasWindowFocus()}"

  private fun publishKey(event: KeyEvent, screen: String, synthetic: Boolean) {
    val deviceName = InputDevice.getDevice(event.deviceId)?.name ?: "unknown"
    val action = if (event.action == KeyEvent.ACTION_UP) "up" else "down"
    val keyName = GamepadKeys.keyName(event.keyCode)
    Log.i(LOG_TAG, "key $keyName action=$action window=$screen device=$deviceName repeat=${event.repeatCount} synthetic=$synthetic")
    sendEvent(
      "onGamepadKey",
      mapOf(
        "keyCode" to event.keyCode,
        "keyName" to keyName,
        "action" to action,
        "repeatCount" to event.repeatCount,
        "window" to screen,
        "deviceName" to deviceName,
        "synthetic" to synthetic,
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
