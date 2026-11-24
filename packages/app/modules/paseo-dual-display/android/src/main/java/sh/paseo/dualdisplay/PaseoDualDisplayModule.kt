package sh.paseo.dualdisplay

import android.Manifest
import android.app.Activity
import android.app.Application
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Color
import android.hardware.display.DisplayManager
import android.hardware.input.InputManager
import android.os.Bundle
import android.os.Handler
import android.database.ContentObserver
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import android.view.Display
import android.view.InputDevice
import android.view.KeyEvent
import android.view.Surface
import androidx.activity.ComponentActivity
import com.facebook.react.uimanager.DisplayMetricsHolder
import expo.modules.interfaces.permissions.PermissionsStatus
import expo.modules.kotlin.Promise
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
  /** The reading a settle check is waiting to see confirmed; see shouldWaitForSettledDensity(). */
  private var pendingSettleTarget: SurfaceTarget? = null
  private var bottomPanelObserved = false
  /** The resolver used at registration, so teardown unregisters from the same one. */
  private var bottomPanelResolver: android.content.ContentResolver? = null
  /** Set from the first resume when the launcher intent cannot name the main activity. */
  private var fallbackHostClassName: String? = null
  /** The keep-alive service is up, so backgrounding may need the tick below. */
  private var keepAliveServiceRunning = false
  /** Ling recorder behind the lower screen's mic; created on the first press. */
  private var speech: LingSpeechRecognition? = null
  private var speechGeneration = 0
  @Volatile private var lastYDownElapsedMs = -1L
  /** Whether the keep-alive tick is currently posted; see updateKeepAliveTick(). */
  private var keepAliveTicking = false
  /**
   * While the app is backgrounded, one event every KEEP_ALIVE_TICK_MS is how JS keeps the daemon
   * connection alive: React Native removes the JS timer frame callback when the host pauses, and
   * events are still delivered to a paused host.
   */
  private val keepAliveTick = object : Runnable {
    override fun run() {
      sendEvent("onKeepAliveTick")
      mainHandler.postDelayed(this, KEEP_ALIVE_TICK_MS)
    }
  }
  /**
   * Payload counter shared by every event and the snapshot. JS applies a payload only when its
   * sequence is newer, so events and the snapshot cannot be reordered by their delivery.
   */
  private var sequence = 0L
  /**
   * Immutable snapshot, replaced on main and read from the JS thread. Reading the live fields from
   * JS would mix two moments of the lifecycle and has no visibility guarantee (P2-02 review,
   * important 3).
   */
  @Volatile
  private var publishedSnapshot: Map<String, Any?> = emptyMap()
  /**
   * Surface epoch. It increases on every mount, remount and release, so JS can tell a payload that
   * describes the window in front of the user from one a window that no longer exists produced.
   */
  private var surfaceEpoch = 0
  /**
   * THOR(bottom-theme): the app theme's surface as last reported by JS. A host created after the
   * report (activity recreate) takes its colour from here instead of the system's window background.
   */
  private var bottomWindowBackground: Int? = null
  /** Last published facts, so a cold-start snapshot describes the current window and not zero. */
  private var surfaceMetrics: BottomSurfaceMetrics? = null
  private val imeCache = ImeInsetCache()
  private var imeBottomPx = 0
  private var imeDensityDpi = 0
  /** Epoch the current IME value belongs to; a snapshot has to report it, not a newer one. */
  private var imeGeneration = 0
  /** Sequence of the last IME payload, so the snapshot carries the same ordering key. */
  private var imeSequence = 0L
  /**
   * The two sticks' repeat rhythms, one per stick (P2-33). One pair for the whole module: both
   * windows are wrapped, but only the focused one receives motion events, so a second pair would
   * only duplicate readings.
   */
  private val sticks = GamepadSticks(
    left = GamepadStickRepeat(
      stick = GamepadStick.STICK_LEFT,
      emit = ::publishStick,
      post = { delayMs, action -> mainHandler.postDelayed(action, delayMs) },
      cancel = { action -> mainHandler.removeCallbacks(action) },
    ),
    right = GamepadStickRepeat(
      stick = GamepadStick.STICK_RIGHT,
      emit = ::publishStick,
      post = { delayMs, action -> mainHandler.postDelayed(action, delayMs) },
      cancel = { action -> mainHandler.removeCallbacks(action) },
    ),
  )
  /**
   * The cross's repeat edges. Shared like the stick's rhythm: both windows are wrapped, but only the
   * focused one receives motion events (P2-30).
   */
  private val hatPresses = GamepadHatPresses(
    emit = { keyCode, action, screen, deviceId, source ->
      publishPress(
        keyCode = keyCode,
        action = action,
        repeatCount = 0,
        screen = screen,
        deviceId = deviceId,
        source = source,
        synthetic = false,
        viaHat = true,
      )
    },
    post = { delayMs, action -> mainHandler.postDelayed(action, delayMs) },
    cancel = { action -> mainHandler.removeCallbacks(action) },
  )
  private val keyRouter =
    GamepadKeyRouter(::publishKey, ::dispatchBackToTop, sticks, hatPresses)
  /**
   * Installs the top window's key wrapper only while the second screen is actually in use. A
   * single-screen app must behave like upstream, and an installed wrapper consumes gamepad keys
   * (P2-02 review, important 4).
   */
  private val topKeyRouting = KeyRoutingGate<android.view.Window>(
    observe = { window -> keyRouter.observe(window, GamepadKeyRouter.SCREEN_TOP) },
    release = { window -> keyRouter.release(window) },
  )
  private val topInlineIme = InlineImeWindow()
  /**
   * The bottom panel switch is a setting, not a display state on this device, so it has to be
   * observed like one. Read-only: nothing here writes settings.
   */
  private val bottomPanelObserver = object : ContentObserver(mainHandler) {
    override fun onChange(selfChange: Boolean) = onMain { displayChanged("bottom-panel") }
  }

  /**
   * A pad that goes away stops reporting, so the readings that would end a held direction or a held
   * stick never arrive: without this the repeats run into a screen nobody can stop (P2-33a).
   */
  private val inputDeviceListener = object : InputManager.InputDeviceListener {
    override fun onInputDeviceAdded(deviceId: Int) = Unit

    override fun onInputDeviceChanged(deviceId: Int) = Unit

    override fun onInputDeviceRemoved(deviceId: Int) = onMain {
      Log.i(LOG_TAG, "input device removed id=$deviceId")
      hatPresses.onDeviceRemoved(deviceId)
      sticks.onDeviceRemoved(deviceId)
    }
  }

  override fun definition() = ModuleDefinition {
    Name("PaseoDualDisplay")
    Events(
      "onDisplaysChanged",
      "onGamepadKey",
      // One stick's reading while it is off centre, `stick` naming which one; see GamepadStickRepeat.
      "onGamepadStick",
      // One complete snapshot per change: JS keeps the highest sequence and never has to merge
      // partial payloads from different fields (P2-02 review, blocker).
      "onDualSnapshot",
      // A nudge for JS while its host is paused; see updateKeepAliveTick().
      "onKeepAliveTick",
      // THOR(speech): Ling words arrive as they are heard, then once final, and every session ends
      // with `onSpeechEnd`. `onSpeechLevel` streams throttled mic volume only while recording.
      "onSpeechLevel",
      "onSpeechPartial",
      "onSpeechResult",
      "onSpeechError",
      "onSpeechEnd",
    )
    // JS module methods run on the JS thread; every window and view touch has to happen on main.
    Function("enable") { onMain { enable() } }
    Function("getDisplays") { displays().map { it.toJsMap() } }
    // Cold start and reconnect read the current facts instead of starting from zero. The value is an
    // immutable map published on main, so this call on the JS thread never touches live state.
    Function("getState") { publishedSnapshot }
    // P2-17: the keep-alive service keeps the process (and with it this JS runtime and the daemon
    // connection) alive in the background. Starting a service touches no window and no view, so it
    // runs on the calling thread: posting it to main would throw away the answer JS acts on.
    Function("startKeepAlive") {
      val started = reactContext()?.let(KeepAliveService::start) ?: false
      // The service start itself is synchronous (JS acts on the answer); the tick bookkeeping that
      // follows it belongs to main, next to every other lifecycle-driven change.
      if (started) {
        onMain {
          keepAliveServiceRunning = true
          updateKeepAliveTick()
        }
      }
      started
    }
    Function("stopKeepAlive") {
      reactContext()?.let(KeepAliveService::stop)
      Unit
    }
    // THOR(bottom-theme): the lower window's decor colour comes from the activity theme, which is
    // `DayNight` and follows the system rather than the app's own theme. JS reports the theme's
    // surface, so a pixel the React tree has not painted yet shows the app's background. Touches a
    // window, so it runs on main like every other window change.
    Function("setBottomWindowBackground") { value: String ->
      onMain {
        val color = windowBackgroundColor(value) ?: return@onMain
        bottomWindowBackground = color
        host?.setWindowBackground(color)
        Log.i(LOG_TAG, "window background applied color=$value")
      }
      Unit
    }
    // THOR(speech): the lower screen's mic and a held X both use the Ling recorder. The answer tells
    // JS whether the press started anything; every failure also arrives as `onSpeechError`, because
    // a permission prompt answers long after the press.
    AsyncFunction("startSpeech") { options: Map<String, Any?>, promise: Promise ->
      onMain {
        val source = options["source"] as? String
        val originElapsedMs = consumeOriginElapsedMs(source)
        Log.i(
          LOG_TAG,
          "ling timing event=native-start source=${source ?: "unknown"} " +
            "t=${maxOf(0L, SystemClock.elapsedRealtime() - originElapsedMs)}ms",
        )
        startSpeech(options["locale"] as? String, originElapsedMs, promise)
      }
    }
    Function("stopSpeech") {
      onMain { speech?.stop() }
      Unit
    }
    Function("cancelSpeech") {
      onMain {
        speechGeneration++
        speech?.cancel()
      }
      Unit
    }
    // THOR(speech): whether this device can create the native recorder. A missing Ling key is
    // reported by startSpeech so the UI can explain configuration instead of silently falling back.
    Function("isLingSpeechAvailable") {
      reactContext()?.let(LingSpeechRecognition::isAvailable) ?: false
    }
    Function("hasLingKey") {
      appContext.reactContext?.let { !LingKeyStore(it).load().isNullOrBlank() } ?: false
    }
    Function("setLingKey") { value: String ->
      val context = appContext.reactContext ?: throw IllegalStateException("No Android context")
      LingKeyStore(context).save(value)
    }
    // Nothing is registered on creation: the build switch lives in JS, so the activity callbacks,
    // the display listener and the window key wrappers start only when JS calls enable(). That is
    // what keeps an ordinary build free of PaseoDual logging and of key interception.
    //
    // Teardown runs on main like everything else that touches windows and views; `disable()` is the
    // single place that unregisters, so the module cannot leave a callback behind.
    OnDestroy {
      onMain {
        // A session does not survive its module: releasing it hands the microphone back.
        speech?.release()
        speech = null
        disable()
      }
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
      // This is the only place that may pin the fallback host class.
      if (!isMainActivity(activity, rememberHost = true)) return@onMain
      activityRef = WeakReference(activity)
      // enable() and the first resume can arrive before onActivityStarted is reported to us, and a
      // pause/resume pair (a dialog, another activity) never left the foreground at all.
      foreground = true
      Log.i(
        LOG_TAG,
        "activity resumed ${activity.javaClass.simpleName} observed=${keyRouter.observedCount} " +
          focusSnapshot(),
      )
      sync("activity-resumed")
      updateKeepAliveTick()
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
      // The wrapper belongs to this activity's window; releasing it also drops the gate, so a later
      // resume installs it again rather than leaving a dead one in place.
      topKeyRouting.update(enabled = false, target = null)
      topInlineIme.release()
      pendingSettleTarget = null
      clearSettleCheck()
      host?.releaseAll("activity-destroyed")
      host = null
      surfaceMetrics = null
      publishSnapshot("activity-destroyed")
      activityRef = null
    }

    override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) = Unit

    override fun onActivityStarted(activity: Activity) = onMain {
      // Only the activity this module is currently hosting. A replaced instance still reports
      // start/stop, and acting on those calls would hide or resurrect the wrong host's window
      // (P2-02 review, important 2).
      if (!isHostActivity(activity)) {
        Log.i(LOG_TAG, "activity started ${activity.javaClass.simpleName} host=false")
        return@onMain
      }
      foreground = true
      Log.i(LOG_TAG, "activity started ${activity.javaClass.simpleName} host=true")
      // sync() resumes a surface hidden on stop, or mounts one the display changes made necessary
      // while the app was in the background.
      sync("activity-started")
      publishSnapshot("activity-started")
      updateKeepAliveTick()
    }

    /**
     * Leaving the foreground ends a held direction and both held sticks on both screens: the
     * windows stop receiving the readings that would end them, and a press or a scroll that
     * repeats into a paused app is one nobody can stop (P2-30 review, blocker; sticks in P2-33).
     */
    override fun onActivityPaused(activity: Activity) = onMain {
      if (!isHostActivity(activity)) {
        Log.i(LOG_TAG, "activity paused ${activity.javaClass.simpleName} host=false")
        return@onMain
      }
      Log.i(LOG_TAG, "activity paused ${activity.javaClass.simpleName} host=true")
      hatPresses.onReleased()
      sticks.onReleased()
    }

    /**
     * The bottom screen follows the activity: on stop it is hidden and given back to the system while
     * the surface itself stays alive, so the console keeps its state (user decision 11-08, L6).
     */
    override fun onActivityStopped(activity: Activity) = onMain {
      if (!isHostActivity(activity)) {
        Log.i(LOG_TAG, "activity stopped ${activity.javaClass.simpleName} host=false")
        return@onMain
      }
      foreground = false
      Log.i(LOG_TAG, "activity stopped ${activity.javaClass.simpleName} host=true")
      pendingSettleTarget = null
      clearSettleCheck()
      host?.suspend("activity-stopped")
      updateKeyRouting()
      publishSnapshot("activity-stopped")
      updateKeepAliveTick()
    }

    override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit
  }

  /**
   * Only the app's own main activity owns the top screen. The process also hosts picker and
   * permission activities; wrapping their windows would route their keys into the dual-screen router
   * and keep a reference to them after they finish.
   */
  private fun isMainActivity(activity: Activity, rememberHost: Boolean = false): Boolean {
    val launcher = launcherActivityClassName()
    val host = resolveHostClass(
      launcherClass = launcher,
      rememberedClass = fallbackHostClassName,
      candidate = activity.javaClass.name,
      remember = rememberHost,
    )
    if (host == null) {
      Log.i(LOG_TAG, "activity ${activity.javaClass.simpleName} host=unknown")
      return false
    }
    if (launcher == null && fallbackHostClassName == null && rememberHost) {
      // The launcher intent could not name the main activity: the first activity that actually
      // resumes becomes this module's host. Observing every activity instead would wrap picker and
      // permission windows too (P2-02 review, suggestion).
      fallbackHostClassName = host
      Log.w(LOG_TAG, "main activity unresolved, first resumed host=$host")
    }
    return activity.javaClass.name == host
  }

  /** This module's current host: the main activity, and the specific instance it follows. */
  private fun isHostActivity(activity: Activity): Boolean {
    if (!isMainActivity(activity)) return false
    return isCurrentHost(activity, activityRef?.get(), appContext.currentActivity)
  }

  private fun launcherActivityClassName(): String? {
    if (mainActivityResolved) return resolvedMainActivityClassName
    val context = appContext.reactContext ?: return null
    mainActivityResolved = true
    val name =
      context.packageManager.getLaunchIntentForPackage(context.packageName)?.component?.className
    if (name == null) {
      Log.w(LOG_TAG, "main activity unresolved: launcher intent has no component")
    } else {
      Log.i(LOG_TAG, "main activity resolved name=$name")
    }
    resolvedMainActivityClassName = name
    return name
  }

  private var callbacksRegistered = false
  private var inputManager: InputManager? = null
  private var inputDevicesObserved = false

  private companion object {
    /** How long a just-turned-on display needs before its density is trustworthy on this device. */
    const val SETTLE_DELAY_MS = 600L

    /**
     * Matches the daemon client's own liveness heartbeat cadence
     * (`LIVENESS_HEARTBEAT_INTERVAL_MS` in the client).
     */
    const val KEEP_ALIVE_TICK_MS = 10_000L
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
    registerInputDevices()
    manager.registerDisplayListener(this, mainHandler)
    publishDisplays("enabled")
    sync("enabled")
    publishSnapshot("enabled")
  }

  private fun disable() {
    if (!enabled) return
    enabled = false
    foreground = false
    displayManager?.unregisterDisplayListener(this)
    unregisterBottomPanelObserver()
    unregisterInputDevices()
    // Unregistering from the same place that registered is what makes "module destroyed" leave no
    // lifecycle callback behind, whichever thread the module happens to be destroyed on.
    unregisterActivityCallbacks()
    pendingSettleTarget = null
    clearSettleCheck()
    topInlineIme.release()
    keyRouter.releaseAll()
    // The windows are gone, so nothing will report the reading that ends a held stick: the pad's
    // repeat would outlive the module that listens to it (P2-33a).
    sticks.onReleased()
    host?.releaseAll("module-destroyed")
    host = null
    // The keep-alive service outlives the bottom window on purpose, but not the module: leaving it
    // running would show a "connected" notification behind an app that is gone.
    keepAliveServiceRunning = false
    updateKeepAliveTick()
    reactContext()?.let(KeepAliveService::stop)
  }

  /**
   * Posts or drops the keep-alive tick. It runs only while the service is up and the activity is
   * stopped: in the foreground JS has its own timers, and the client's liveness heartbeat needs no
   * help.
   */
  private fun updateKeepAliveTick() {
    val shouldTick = keepAliveServiceRunning && !foreground
    if (shouldTick == keepAliveTicking) return
    keepAliveTicking = shouldTick
    mainHandler.removeCallbacks(keepAliveTick)
    if (shouldTick) {
      mainHandler.postDelayed(keepAliveTick, KEEP_ALIVE_TICK_MS)
      Log.i(LOG_TAG, "keep alive tick start intervalMs=$KEEP_ALIVE_TICK_MS")
    } else {
      Log.i(LOG_TAG, "keep alive tick stop")
    }
  }

  private fun displayChanged(reason: String) = onMain {
    publishDisplays(reason)
    sync(reason)
    publishSnapshot(reason)
  }

  /**
   * THOR(speech): the press that records a Ling segment stream.
   *
   * A refused `RECORD_AUDIO` and a missing permissions module answer with a code, because the press
   * itself has no error of its own. The permission is asked for here the first time and remembered
   * by the system afterwards.
   */
  private fun consumeOriginElapsedMs(source: String?): Long {
    val now = SystemClock.elapsedRealtime()
    val yDown = lastYDownElapsedMs
    lastYDownElapsedMs = -1L
    return if (source == "y" && yDown in 0L..now) yDown else now
  }

  private fun startSpeech(locale: String?, originElapsedMs: Long, promise: Promise) {
    val generation = ++speechGeneration
    val context = appContext.reactContext
    if (context == null) {
      Log.w(LOG_TAG, "speech start refused reason=no-context")
      promise.resolve(false)
      return
    }
    if (hasRecordAudio(context)) {
      promise.resolve(startRecognizer(originElapsedMs))
      return
    }
    val permissions = appContext.permissions
    if (permissions == null) {
      Log.w(LOG_TAG, "speech start refused reason=no-permissions-module")
      speechError(SpeechRecognitionSupport.PERMISSION_DENIED, "no-permissions-module")
      promise.resolve(false)
      return
    }
    Log.i(LOG_TAG, "speech permission requested")
    permissions.askForPermissions(
      { result ->
        onMain {
          if (generation != speechGeneration) {
            promise.resolve(false)
            return@onMain
          }
          val granted =
            result[Manifest.permission.RECORD_AUDIO]?.status == PermissionsStatus.GRANTED
          Log.i(LOG_TAG, "speech permission granted=$granted")
          if (granted) {
            promise.resolve(startRecognizer(originElapsedMs))
          } else {
            speechError(SpeechRecognitionSupport.PERMISSION_DENIED, "record-audio-denied")
            promise.resolve(false)
          }
        }
      },
      Manifest.permission.RECORD_AUDIO,
    )
  }

  private fun startRecognizer(originElapsedMs: Long): Boolean {
    val context = appContext.reactContext ?: return false
    val current = speech ?: LingSpeechRecognition(context, speechHandlers).also { speech = it }
    return current.start(originElapsedMs)
  }

  private fun hasRecordAudio(context: Context): Boolean =
    context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) ==
      PackageManager.PERMISSION_GRANTED

  private fun speechError(code: String, detail: String) {
    sendEvent("onSpeechError", mapOf("code" to code, "detail" to detail))
  }

  /** Main thread only: reads the same facts the snapshot reports. */
  private fun cancelSpeechWhenHidden() {
    if (speech?.isListening != true) return
    if (foreground && bottomDisplayOn()) return
    Log.i(LOG_TAG, "speech cancel reason=hidden foreground=$foreground")
    speech?.cancel()
  }

  private val speechHandlers = object : LingSpeechRecognition.Handlers {
    override fun level(level: Double, db: Double) {
      sendEvent("onSpeechLevel", mapOf("level" to level, "db" to db))
    }

    override fun partial(text: String) {
      sendEvent("onSpeechPartial", mapOf("text" to text))
    }

    override fun result(text: String) {
      sendEvent("onSpeechResult", mapOf("text" to text))
    }

    override fun error(code: String, detail: String) {
      speechError(code, detail)
    }

    override fun end() {
      sendEvent("onSpeechEnd")
    }
  }

  /** Mounts or unmounts the bottom surface so it matches the current displays and activity. */
  private fun sync(reason: String, settleElapsed: Boolean = false) {
    syncSurface(reason, settleElapsed)
    // The wrapper follows the resulting state, not the reason that triggered this pass: every early
    // return above still has to leave single-screen input untouched.
    updateKeyRouting()
  }

  /**
   * Routes the top window's keys only while the second screen is in use, and releases the wrapper
   * when it is not. A released wrapper passes keys through, so a single-screen app keeps upstream
   * behaviour (P2-02 review, important 4).
   */
  private fun updateKeyRouting() {
    val route = shouldRouteKeys(
      // Visible, not just mounted: a suspended window is hidden, and while a density check is
      // pending the surface stays mounted but must not swallow keys.
      surfaceVisible = host?.isVisible == true,
      bottomDisplayOn = bottomDisplayOn(),
      foreground = foreground,
    )
    val target = if (route) activityRef?.get()?.window else null
    if (topKeyRouting.isRouting != route) {
      Log.i(
        LOG_TAG,
        "key routing dual=$route reason=state observed=${keyRouter.observedCount} " +
          "window=${target?.let { "current" } ?: "none"}",
      )
    }
    topKeyRouting.update(route, target)
    topInlineIme.update(target)
  }

  private fun syncSurface(reason: String, settleElapsed: Boolean = false) {
    // A stopped app keeps its mounted surface hidden (L6); the next start resumes or rebuilds it.
    if (!enabled || !foreground) return
    val activity = currentActivity() ?: return
    if (activity.isFinishing || activity.isDestroyed) return
    if (!isMainActivity(activity)) return
    val bottomDisplay = presentationDisplays().firstOrNull { it.first.role == ROLE_BOTTOM }
    if (bottomDisplay == null) {
      pendingSettleTarget = null
      clearSettleCheck()
      // The display itself is gone; its window has nothing to attach to any more.
      host?.unmount("bottom-removed reason=$reason")
      return
    }
    val bottom = bottomDisplay.takeIf {
      it.first.state == "on" && !isBottomPanelClosedNow()
    }
    if (bottom == null) {
      pendingSettleTarget = null
      clearSettleCheck()
      // Off but still present: hide it and keep the surface. Unmounting here rebuilt the whole
      // bottom tree on every lid cycle, because the display reports ON a moment after the activity
      // starts (thor-results/P2-02/final/v3-round1-lid-opened.txt).
      host?.suspend("bottom-off reason=$reason")
      return
    }
    val (info, display) = bottom
    val surfaceDensityDpi = resolveBottomSurfaceDensityDpi(hostDensityDpi(activity), info.densityDpi)
    val next = SurfaceTarget(info.displayId, info.widthPx, info.heightPx, surfaceDensityDpi)
    val mounted = host?.mountedTarget()
    if (shouldWaitForSettledDensity(mounted, next, pendingSettleTarget, settleElapsed)) {
      // Wait for the deferred timer before acting on a density-only change; unrelated syncs
      // arriving during the 600ms window keep the existing timer running instead of bypassing it.
      val alreadyWaiting = pendingSettleTarget == next && pendingSettleCheck != null
      pendingSettleTarget = next
      if (!alreadyWaiting) {
        scheduleSettleCheck(reason)
      }
      return
    }
    pendingSettleTarget = null
    clearSettleCheck()
    hostFor(activity).mount(
      BottomDisplayInfo(
        display = display,
        displayId = info.displayId,
        widthPx = info.widthPx,
        heightPx = info.heightPx,
        densityDpi = surfaceDensityDpi,
        rawDensityDpi = info.densityDpi,
      ),
      reason,
    )
  }

  /**
   * Density used by React Native's process-global `DisplayMetricsHolder` / `PixelUtil` (display 0).
   * Pinning the bottom surface to it keeps Yoga frames and `TextLayoutManager` in one scale (P2-59).
   */
  private fun hostDensityDpi(activity: Activity): Int {
    DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity.applicationContext)
    val holderDensityDpi = DisplayMetricsHolder.getScreenDisplayMetrics().densityDpi
    return if (holderDensityDpi > 0) holderDensityDpi else activity.resources.displayMetrics.densityDpi
  }

  /**
   * One deferred re-read of the display geometry. Cancelled by the next sync and by teardown, so a
   * pending check cannot act on a window that is already gone (L4).
   */
  private fun scheduleSettleCheck(reason: String) {
    clearSettleCheck()
    val check = Runnable {
      pendingSettleCheck = null
      Log.i(LOG_TAG, "settle check after=$reason pending=$pendingSettleTarget")
      sync("settle-$reason", settleElapsed = true)
      publishSnapshot("settle-$reason")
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
        publishSnapshot(stateReason)
      },
      nextGeneration = { ++surfaceEpoch },
      publishSurfaceMetrics = { metrics ->
        surfaceMetrics = metrics
        publishSnapshot("surface-metrics")
      },
      publishImeInset = { generation, bottomPx, densityDpi ->
        if (imeCache.accept(generation, bottomPx, densityDpi, surfaceEpoch)) {
          publishSnapshot("ime")
        } else {
          // A probe from a window that is gone: dropping it here is what keeps the snapshot from
          // carrying a keyboard height that no longer exists (P2-02 review, important 3).
          Log.i(LOG_TAG, "ime ignored generation=$generation current=$surfaceEpoch")
        }
      },
      onWindowShown = { window -> keyRouter.observe(window, GamepadKeyRouter.SCREEN_BOTTOM) },
      onWindowHidden = { window -> keyRouter.release(window) },
    )
    host = created
    bottomWindowBackground?.let(created::setWindowBackground)
    return created
  }

  /** `#RRGGBB` from the theme; an unparseable value keeps the previous colour and says why. */
  private fun windowBackgroundColor(value: String): Int? = try {
    Color.parseColor(value)
  } catch (error: IllegalArgumentException) {
    Log.w(LOG_TAG, "window background ignored color=$value error=${error.message}")
    null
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

  private fun publishKey(event: KeyEvent, screen: String, synthetic: Boolean) = publishPress(
    keyCode = event.keyCode,
    action = event.action,
    repeatCount = event.repeatCount,
    screen = screen,
    deviceId = event.deviceId,
    source = event.source,
    synthetic = synthetic,
    viaHat = false,
  )

  private fun publishPress(
    keyCode: Int,
    action: Int,
    repeatCount: Int,
    screen: String,
    deviceId: Int,
    source: Int,
    synthetic: Boolean,
    viaHat: Boolean,
  ) {
    val deviceName = InputDevice.getDevice(deviceId)?.name ?: "unknown"
    val actionName = if (action == KeyEvent.ACTION_UP) "up" else "down"
    val keyName = GamepadKeys.keyName(keyCode)
    if (keyCode == KeyEvent.KEYCODE_BUTTON_Y && action == KeyEvent.ACTION_DOWN && repeatCount == 0) {
      lastYDownElapsedMs = SystemClock.elapsedRealtime()
      Log.i(LOG_TAG, "ling timing event=y-down t=0ms")
    }
    Log.i(
      LOG_TAG,
      "key $keyName action=$actionName window=$screen device=$deviceName repeat=$repeatCount " +
        "source=0x${Integer.toHexString(source)} synthetic=$synthetic hat=$viaHat",
    )
    sendEvent(
      "onGamepadKey",
      mapOf(
        "keyCode" to keyCode,
        "keyName" to keyName,
        "action" to actionName,
        "repeatCount" to repeatCount,
        "window" to screen,
        "deviceName" to deviceName,
        "synthetic" to synthetic,
      ),
    )
  }

  /** The last stick reading JS was told about, so a held one is logged once and not per repeat. */
  private var publishedStick: String? = null

  private fun publishStick(stick: String, x: Float, y: Float) {
    // A held reading is repeated on purpose; only the change is worth a log line, but every repeat
    // has to reach JS or the scroll stops as soon as the pad goes quiet.
    val line = "$stick x=$x y=$y"
    if (publishedStick != line) {
      publishedStick = line
      Log.i(LOG_TAG, "stick $line")
    }
    sendEvent(
      "onGamepadStick",
      mapOf(
        "stick" to stick,
        "axisX" to x.toDouble(),
        "axisY" to y.toDouble(),
      ),
    )
  }

  private inline fun onMain(crossinline block: () -> Unit) {
    if (Looper.myLooper() == Looper.getMainLooper()) block() else mainHandler.post { block() }
  }

  private fun reactContext(): Context? = appContext.reactContext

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
   * Publishes the whole state: the facts that decide dual-screen mode, the bottom surface's geometry
   * and its keyboard height, with one sequence number.
   *
   * Every change goes through here — there are no per-field events. A partial event would have to be
   * merged against a snapshot by sequence, and a newer payload carrying only one field would then
   * make the snapshot's other fields look old (P2-02 review, blocker).
   */
  private fun publishSnapshot(reason: String) {
    // A session talks into a box the user can see. Backgrounding the app or closing the Thor panel
    // takes that box away, and the engine would hold the microphone for a screen nobody is looking
    // at — so the session ends here instead of waiting for a callback that may never come.
    cancelSpeechWhenHidden()
    val sequence = nextSequence()
    val mounted = host?.isMounted == true
    val visible = host?.isVisible == true
    val displayOn = bottomDisplayOn()
    Log.i(
      LOG_TAG,
      "state reason=$reason mounted=$mounted visible=$visible displayOn=$displayOn " +
        "foreground=$foreground generation=$surfaceEpoch sequence=$sequence",
    )
    val payload = mapOf(
      "sequence" to sequence,
      "reason" to reason,
      "dual" to mapOf(
        "surfaceMounted" to mounted,
        // Visible is what "dual-screen mode is on" means: a suspended window is hidden even though
        // the surface still exists (P2-02 review, important 4).
        "surfaceVisible" to visible,
        "displayOn" to displayOn,
        "foreground" to foreground,
        "displayId" to bottomDisplayId(),
        "generation" to surfaceEpoch,
        "reason" to reason,
      ),
      "metrics" to surfaceMetrics?.toJsMap(),
      "ime" to imeCache.toJsMap(),
    )
    publishedSnapshot = payload
    sendEvent("onDualSnapshot", payload)
  }

  /** One counter for the snapshot and its events, so JS can compare any two of them. */
  private fun nextSequence(): Long = ++sequence

  private fun bottomDisplayOn(): Boolean {
    val displayOn = presentationDisplays().any { (info, _) ->
      info.role == ROLE_BOTTOM && info.state == "on"
    }
    return isBottomVisible(displayOn, isBottomPanelClosedNow())
  }

  private fun registerBottomPanelObserver() {
    if (bottomPanelObserved) return
    val resolver = appContext.reactContext?.contentResolver ?: return
    // THOR(vendor-dual-screen-mode): closing the bottom screen leaves Display.State ON, so we
    // observe this vendor setting (PLAN 2026-11-08 P2-02).
    resolver.registerContentObserver(
      Settings.System.getUriFor(BOTTOM_PANEL_MODE_KEY),
      false,
      bottomPanelObserver,
    )
    // Keep the resolver used here: appContext.reactContext can be gone by teardown, and the
    // observer would then never be unregistered.
    bottomPanelResolver = resolver
    bottomPanelObserved = true
    Log.i(LOG_TAG, "bottom panel observer registered closed=${isBottomPanelClosedNow()}")
  }

  private fun unregisterBottomPanelObserver() {
    if (!bottomPanelObserved) return
    bottomPanelResolver?.unregisterContentObserver(bottomPanelObserver)
    bottomPanelResolver = null
    bottomPanelObserved = false
  }

  private fun registerInputDevices() {
    if (inputDevicesObserved) return
    val context = appContext.reactContext ?: return
    val manager = context.getSystemService(InputManager::class.java) ?: return
    manager.registerInputDeviceListener(inputDeviceListener, mainHandler)
    // Kept like the resolver above: appContext.reactContext can be gone by teardown.
    inputManager = manager
    inputDevicesObserved = true
  }

  private fun unregisterInputDevices() {
    if (!inputDevicesObserved) return
    inputManager?.unregisterInputDeviceListener(inputDeviceListener)
    inputManager = null
    inputDevicesObserved = false
  }

  /** Main thread only: the setting is read here and folded into every dual-state payload. */
  private fun isBottomPanelClosedNow(): Boolean {
    val resolver = bottomPanelResolver ?: appContext.reactContext?.contentResolver ?: return false
    // THOR(vendor-dual-screen-mode): closing the bottom screen leaves Display.State ON, so we rely
    // on this vendor setting (PLAN 2026-11-08 P2-02).
    val mode = Settings.System.getInt(resolver, BOTTOM_PANEL_MODE_KEY, 0)
    return isBottomPanelClosed(mode)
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
