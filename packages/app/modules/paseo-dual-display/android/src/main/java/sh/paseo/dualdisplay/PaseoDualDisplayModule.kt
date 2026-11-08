package sh.paseo.dualdisplay

import android.app.Activity
import android.app.Application
import android.content.Context
import android.hardware.display.DisplayManager
import android.os.Bundle
import android.os.Handler
import android.database.ContentObserver
import android.os.Looper
import android.provider.Settings
import android.util.Log
import android.view.Display
import android.view.InputDevice
import android.view.KeyEvent
import android.view.Surface
import androidx.activity.ComponentActivity
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.lang.ref.WeakReference

class PaseoDualDisplayModule : Module(), DisplayManager.DisplayListener {
  private var displayManager: DisplayManager? = null
  private var enabled = false
  /** The activity is started: the app is in the foreground. */
  private var foreground = false
  private val mainHandler = Handler(Looper.getMainLooper())
  private var activityRef: WeakReference<Activity>? = null
  private var application: Application? = null
  private var resolvedMainActivityClassName: String? = null
  private var mainActivityResolved = false
  private var host: BottomScreenHost? = null
  /** Deferred geometry re-read after a display turns on; see scheduleSettleCheck(). */
  private var pendingSettleCheck: Runnable? = null
  private var bottomPanelObserved = false
  /**
   * Surface epoch. It increases on every mount, remount and release, so JS can tell a payload that
   * describes the window in front of the user from one a window that no longer exists produced.
   */
  private var surfaceEpoch = 0
  /** Last published facts, so a cold-start snapshot describes the current window and not zero. */
  private var surfaceMetrics: BottomSurfaceMetrics? = null
  private var imeBottomPx = 0
  private var imeDensityDpi = 0
  /** Epoch the current IME value belongs to; a snapshot has to report it, not a newer one. */
  private var imeGeneration = 0
  private val keyRouter = GamepadKeyRouter(::publishKey, ::dispatchBackToTop)
  /**
   * The bottom panel switch is a setting, not a display state on this device, so it has to be
   * observed like one. Read-only: nothing here writes settings.
   */
  private val bottomPanelObserver = object : ContentObserver(mainHandler) {
    override fun onChange(selfChange: Boolean) = onMain { displayChanged("bottom-panel") }
  }

  override fun definition() = ModuleDefinition {
    Name("PaseoDualDisplay")
    Events(
      "onDisplaysChanged",
      "onGamepadKey",
      "onDualState",
      "onBottomSurfaceMetrics",
      "onBottomImeInset",
    )
    // JS module methods run on the JS thread; every window and view touch has to happen on main.
    Function("enable") { onMain { enable() } }
    Function("getDisplays") { displays().map { it.toJsMap() } }
    // Cold start and reconnect read the current facts instead of starting from zero.
    Function("getState") { snapshot() }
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
      // enable() and the first resume can arrive before onActivityStarted is reported to us, and a
      // pause/resume pair (a dialog, another activity) never left the foreground at all.
      foreground = true
      keyRouter.observe(activity.window, GamepadKeyRouter.SCREEN_TOP)
      Log.i(
        LOG_TAG,
        "activity resumed ${activity.javaClass.simpleName} observed=${keyRouter.observedCount} " +
          focusSnapshot(),
      )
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
      foreground = false
      host?.releaseAll("activity-destroyed")
      host = null
      surfaceMetrics = null
      publishDualState("activity-destroyed")
      activityRef = null
    }

    override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) = Unit

    override fun onActivityStarted(activity: Activity) = onMain {
      if (!isMainActivity(activity)) return@onMain
      foreground = true
      Log.i(LOG_TAG, "activity started ${activity.javaClass.simpleName}")
      // sync() resumes a surface hidden on stop, or mounts one the display changes made necessary
      // while the app was in the background.
      sync("activity-started")
      publishDualState("activity-started")
    }

    override fun onActivityPaused(activity: Activity) = Unit

    /**
     * The bottom screen follows the activity: on stop it is hidden and given back to the system while
     * the surface itself stays alive, so the console keeps its state (user decision 11-08, L6).
     */
    override fun onActivityStopped(activity: Activity) = onMain {
      if (!isMainActivity(activity)) return@onMain
      foreground = false
      Log.i(LOG_TAG, "activity stopped ${activity.javaClass.simpleName}")
      host?.suspend("activity-stopped")
      publishDualState("activity-stopped")
    }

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

  private companion object {
    /** How long a just-turned-on display needs before its density is trustworthy on this device. */
    const val SETTLE_DELAY_MS = 600L
  }

  private fun registerActivityCallbacks() {
    if (callbacksRegistered) return
    val application = appContext.reactContext?.applicationContext as? Application ?: return
    application.registerActivityLifecycleCallbacks(activityCallbacks)
    this.application = application
    callbacksRegistered = true
    appContext.currentActivity?.let {
      activityRef = WeakReference(it)
      // enable() runs from JS after the activity resumed, so the app is already in the foreground;
      // the callbacks report the next stop.
      foreground = !it.isFinishing && !it.isDestroyed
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
    registerBottomPanelObserver()
    manager.registerDisplayListener(this, mainHandler)
    publishDisplays("enabled")
    sync("enabled")
    publishDualState("enabled")
  }

  private fun disable() {
    if (!enabled) return
    enabled = false
    foreground = false
    displayManager?.unregisterDisplayListener(this)
    unregisterBottomPanelObserver()
    // Unregistering from the same place that registered is what makes "module destroyed" leave no
    // lifecycle callback behind, whichever thread the module happens to be destroyed on.
    unregisterActivityCallbacks()
    clearSettleCheck()
    keyRouter.releaseAll()
    host?.releaseAll("module-destroyed")
    host = null
  }

  private fun displayChanged(reason: String) = onMain {
    publishDisplays(reason)
    sync(reason)
    publishDualState(reason)
  }

  /** Mounts or unmounts the bottom surface so it matches the current displays and activity. */
  private fun sync(reason: String) {
    // A stopped app keeps its mounted surface hidden (L6); the next start resumes or rebuilds it.
    if (!enabled || !foreground) return
    val activity = currentActivity() ?: return
    if (activity.isFinishing || activity.isDestroyed) return
    if (!isMainActivity(activity)) return
    // enable() runs after the activity resumed, so the lifecycle listener has already fired and
    // the window has to be wrapped here too. observe() is idempotent.
    keyRouter.observe(activity.window, GamepadKeyRouter.SCREEN_TOP)
    val bottomDisplay = presentationDisplays().firstOrNull { it.first.role == ROLE_BOTTOM }
    if (bottomDisplay == null) {
      // The display itself is gone; its window has nothing to attach to any more.
      host?.unmount("bottom-removed reason=$reason")
      return
    }
    val bottom = bottomDisplay.takeIf {
      it.first.state == "on" && !isBottomPanelClosedNow()
    }
    if (bottom == null) {
      // Off but still present: hide it and keep the surface. Unmounting here rebuilt the whole
      // bottom tree on every lid cycle, because the display reports ON a moment after the activity
      // starts (thor-results/P2-02/final/v3-round1-lid-opened.txt).
      host?.suspend("bottom-off reason=$reason")
      return
    }
    val (info, display) = bottom
    val next = SurfaceTarget(info.displayId, info.widthPx, info.heightPx, info.densityDpi)
    val mounted = host?.mountedTarget()
    if (mounted != null && requiresRemount(mounted, next) && isDensityOnlyChange(mounted, next)) {
      // The density a display reports right after it turns on is not the final one; decide on the
      // settled reading instead of rebuilding the surface twice.
      scheduleSettleCheck(reason)
      return
    }
    clearSettleCheck()
    hostFor(activity).mount(
      BottomDisplayInfo(
        display = display,
        displayId = info.displayId,
        widthPx = info.widthPx,
        heightPx = info.heightPx,
        densityDpi = info.densityDpi,
      ),
      reason,
    )
  }

  /**
   * One deferred re-read of the display geometry. Cancelled by the next sync and by teardown, so a
   * pending check cannot act on a window that is already gone (L4).
   */
  private fun scheduleSettleCheck(reason: String) {
    clearSettleCheck()
    val check = Runnable {
      pendingSettleCheck = null
      Log.i(LOG_TAG, "settle check after=$reason")
      sync("settle-$reason")
      publishDualState("settle-$reason")
    }
    pendingSettleCheck = check
    mainHandler.postDelayed(check, SETTLE_DELAY_MS)
  }

  private fun clearSettleCheck() {
    pendingSettleCheck?.let(mainHandler::removeCallbacks)
    pendingSettleCheck = null
  }

  private fun hostFor(activity: Activity): BottomScreenHost {
    val existing = host
    if (existing != null && existing.isFor(activity)) return existing
    existing?.releaseAll("activity-changed")
    val created = BottomScreenHost(
      activity = activity,
      publishState = { _, stateReason, displayId ->
        Log.i(LOG_TAG, "surface state reason=$stateReason displayId=$displayId")
        publishDualState(stateReason)
      },
      nextGeneration = { ++surfaceEpoch },
      publishSurfaceMetrics = { metrics ->
        surfaceMetrics = metrics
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
      publishImeInset = { generation, bottomPx, densityDpi ->
        imeBottomPx = bottomPx
        imeDensityDpi = densityDpi
        imeGeneration = generation
        sendEvent(
          "onBottomImeInset",
          mapOf(
            "generation" to generation,
            "bottomPx" to bottomPx,
            "densityDpi" to densityDpi,
          ),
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

  /**
   * Publishes the three facts that decide dual-screen mode. JS composes `isDualActive` from them and
   * never infers them from layout, so every change has to come from here.
   */
  private fun publishDualState(reason: String) {
    val displayOn = bottomDisplayOn()
    val mounted = host?.isMounted == true
    Log.i(
      LOG_TAG,
      "state reason=$reason mounted=$mounted displayOn=$displayOn foreground=$foreground " +
        "generation=$surfaceEpoch",
    )
    sendEvent(
      "onDualState",
      mapOf(
        "surfaceMounted" to mounted,
        "displayOn" to displayOn,
        "foreground" to foreground,
        "displayId" to bottomDisplayId(),
        "generation" to surfaceEpoch,
        "reason" to reason,
      ),
    )
  }

  /** The current facts plus the bottom surface's size and IME height, for a cold start or reconnect. */
  private fun snapshot(): Map<String, Any?> = mapOf(
    "dual" to mapOf(
      "surfaceMounted" to (host?.isMounted == true),
      "displayOn" to bottomDisplayOn(),
      "foreground" to foreground,
      "displayId" to bottomDisplayId(),
      "generation" to surfaceEpoch,
      "reason" to "snapshot",
    ),
    "metrics" to surfaceMetrics?.let { metrics ->
      mapOf(
        "generation" to metrics.generation,
        "widthPx" to metrics.widthPx,
        "heightPx" to metrics.heightPx,
        "densityDpi" to metrics.densityDpi,
      )
    },
    "ime" to mapOf(
      "generation" to imeGeneration,
      "bottomPx" to imeBottomPx,
      "densityDpi" to imeDensityDpi,
    ),
  )

  private fun registerBottomPanelObserver() {
    if (bottomPanelObserved) return
    val resolver = appContext.reactContext?.contentResolver ?: return
    resolver.registerContentObserver(
      Settings.System.getUriFor(BOTTOM_PANEL_MODE_KEY),
      false,
      bottomPanelObserver,
    )
    bottomPanelObserved = true
    Log.i(LOG_TAG, "bottom panel observer registered closed=${isBottomPanelClosedNow()}")
  }

  private fun unregisterBottomPanelObserver() {
    if (!bottomPanelObserved) return
    appContext.reactContext?.contentResolver?.unregisterContentObserver(bottomPanelObserver)
    bottomPanelObserved = false
  }

  private fun isBottomPanelClosedNow(): Boolean {
    val resolver = appContext.reactContext?.contentResolver ?: return false
    val mode = Settings.System.getInt(resolver, BOTTOM_PANEL_MODE_KEY, 0)
    return isBottomPanelClosed(mode)
  }

  /** True when a bottom display exists, its display is on, and the vendor panel switch is not off. */
  private fun bottomDisplayOn(): Boolean {
    val displayOn = presentationDisplays().any { (info, _) ->
      info.role == ROLE_BOTTOM && info.state == "on"
    }
    return isBottomVisible(displayOn, isBottomPanelClosedNow())
  }
  private fun bottomDisplayId(): Int? =
    presentationDisplays().firstOrNull { (info, _) -> info.role == ROLE_BOTTOM }?.first?.displayId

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
    // rotated size. This runs on every state publication, so it is not logged per display: the
    // `displays reason=` line already carries id, mode, size, density and role.
    val mode = display.mode
    val swapped = display.rotation == Surface.ROTATION_90 || display.rotation == Surface.ROTATION_270
    val widthPx = if (swapped) mode.physicalHeight else mode.physicalWidth
    val heightPx = if (swapped) mode.physicalWidth else mode.physicalHeight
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
