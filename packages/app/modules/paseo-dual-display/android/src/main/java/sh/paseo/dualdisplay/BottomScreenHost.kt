package sh.paseo.dualdisplay

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.content.res.Configuration
import android.content.res.Resources
import android.graphics.Rect
import android.graphics.drawable.ColorDrawable
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.Window
import android.view.WindowInsets
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.facebook.react.ReactApplication
import com.facebook.react.interfaces.fabric.ReactSurface

/**
 * Owns the one and only bottom-screen surface. A [ReactSurface] binds its view exactly once, so
 * mounting again creates a new surface and stops plus detaches the previous one.
 */
internal class BottomScreenHost(
  private val activity: Activity,
  private val publishState: (mounted: Boolean, reason: String, displayId: Int?) -> Unit,
  /** Bumps the surface epoch. Every mount, remount and release gets a new one. */
  private val nextGeneration: () -> Int,
  private val publishSurfaceMetrics: (metrics: BottomSurfaceMetrics) -> Unit = {},
  private val publishImeInset: (generation: Int, bottomPx: Int, densityDpi: Int) -> Unit =
    { _, _, _ -> },
  /** Called when this window should start routing keys: mount and resume. */
  private val onWindowShown: (android.view.Window) -> Unit = {},
  /** Called when it must stop: suspend and release. */
  private val onWindowHidden: (android.view.Window) -> Unit = {},
) {
  private var presentation: BottomPresentation? = null
  private var surface: ReactSurface? = null
  private var mountedInfo: BottomDisplayInfo? = null
  private var nextInstanceId = 1
  private var liveInstances = 0
  private var clearKeyboardInline: (() -> Unit)? = null
  private val inlineIme = InlineImeWindow()
  private var clearImeInsets: (() -> Unit)? = null
  /** The surface exists but its window is hidden because the activity stopped (L6). */
  private var suspended = false
  /** Epoch of the current (or last released) surface, for logs that have to line up with JS. */
  private var generation = 0
  /** Density of the mounted display, so a reset can be expressed in the same unit as a reading. */
  private var imeDensityDpi = 0
  /**
   * THOR(bottom-theme): the app theme's surface, or null while JS has not reported one. Kept across
   * mounts so a rebuilt window never falls back to the system's background colour.
   */
  private var windowBackground: Int? = null

  /** True while a surface is mounted, whether or not its window is currently visible. */
  val isMounted: Boolean get() = presentation != null

  /**
   * True while the bottom window is actually showing. A suspended window keeps its surface alive but
   * is hidden, so this — not [isMounted] — is what "the second screen is in use" means.
   */
  val isVisible: Boolean get() = presentation != null && !suspended

  /** What the mounted surface was built for, or null when nothing is mounted. */
  fun mountedTarget(): SurfaceTarget? = mountedInfo?.target()

  fun mount(display: BottomDisplayInfo, reason: String): Boolean {
    mountedInfo?.let { mounted ->
      // Reusing a surface that shows another display, size or density is what leaves the console
      // laid out for the wrong screen after an external display change (P1 review I6).
      if (!requiresRemount(mounted.target(), display.target())) {
        resume(reason)
        return false
      }
      Log.i(LOG_TAG, "surface remount reason=target-changed from=${mounted.target()} to=${display.target()}")
      release("display-changed")
    }
    val reactHost = (activity.application as? ReactApplication)?.reactHost ?: run {
      Log.w(LOG_TAG, "surface skipped reason=no-react-host")
      return false
    }
    // The epoch is bumped before the window exists, so every payload this window produces already
    // carries the current number and JS cannot confuse it with the previous surface's.
    generation = nextGeneration()
    imeDensityDpi = display.densityDpi
    val instanceId = nextInstanceId++
    val host = BottomPresentation(activity, display.display, windowBackground)
    val surfaceContext = createPinnedDensityContext(host.context, display.densityDpi)
    val created = reactHost.createSurface(surfaceContext, BOTTOM_SURFACE_NAME, initialProps(display))
    val view = created.view ?: run {
      Log.w(LOG_TAG, "surface skipped id=$instanceId reason=no-view")
      return false
    }
    host.setContentView(
      view,
      ViewGroup.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.MATCH_PARENT,
      ),
    )
    clearKeyboardInline = keepKeyboardInline(host)
    clearImeInsets = publishImeInsets(host, display.densityDpi)
    presentation = host
    surface = created
    mountedInfo = display
    suspended = false
    liveInstances += 1
    host.setOnDismissListener {
      if (presentation === host) {
        release(reason = "presentation-dismissed")
      }
    }
    host.show()
    inlineIme.update(host.window)
    host.window?.let(onWindowShown)
    created.start()
    val actualDensityDpi = surfaceContext.resources.displayMetrics.densityDpi
    Log.i(
      LOG_TAG,
      "surface mounted id=$instanceId generation=$generation live=$liveInstances " +
        "displayId=${display.displayId} ${display.widthPx}x${display.heightPx}px " +
        "@${display.densityDpi}dpi raw=${display.rawDensityDpi}dpi surfaceContext=${actualDensityDpi}dpi",
    )
    publishSurfaceMetrics(
      BottomSurfaceMetrics(
        generation = generation,
        widthPx = display.widthPx,
        heightPx = display.heightPx,
        densityDpi = display.densityDpi,
      ),
    )
    publishState(true, "mounted", display.displayId)
    return true
  }

  fun unmount(reason: String) {
    release(reason)
  }

  /**
   * Hides the window and gives the bottom screen back to the system while keeping the surface
   * alive. `hide()` only toggles the window's visibility, so the React tree, its state and the
   * keyboard client are not rebuilt when the app comes back (L6).
   */
  fun suspend(reason: String) {
    val host = presentation ?: return
    if (suspended) return
    suspended = true
    inlineIme.release()
    // A hidden window must not keep routing keys either.
    host.window?.let(onWindowHidden)
    host.hide()
    Log.i(LOG_TAG, "surface suspended reason=$reason generation=$generation live=$liveInstances")
  }

  private fun resume(reason: String) {
    val host = presentation ?: return
    if (!suspended) return
    suspended = false
    host.show()
    inlineIme.update(host.window)
    host.window?.let(onWindowShown)
    Log.i(LOG_TAG, "surface resumed reason=$reason generation=$generation")
  }

  private fun release(reason: String) {
    val host = presentation ?: return
    val created = surface
    presentation = null
    surface = null
    mountedInfo = null
    suspended = false
    // Listener and pending-post cleanup runs while the window still exists, before stop/detach:
    // a deferred re-attempt that fires after the view tree is gone would touch a dead window.
    clearKeyboardInline?.invoke()
    clearKeyboardInline = null
    inlineIme.release()
    clearImeInsets?.invoke()
    clearImeInsets = null
    // Stop before detach: the surface must unmount its shadow tree while the view still exists.
    created?.stop()
    created?.detach()
    host.window?.let(onWindowHidden)
    // Dismissed unconditionally: `Presentation.isShowing()` already reports false for a window that
    // was hidden by `suspend()`, while the window itself is still attached. Gating on it left a
    // second presentation window behind after every stop/display-off cycle (thor-results/P2-02).
    host.dismiss()
    Log.i(LOG_TAG, "surface window dismissed reason=$reason dismissed=${host.window == null}")
    liveInstances -= 1
    generation = nextGeneration()
    // The window that measured the keyboard is gone: publish the reset under the new epoch, so the
    // value cannot come back from a late event of that window.
    publishImeInset(generation, 0, imeDensityDpi)
    Log.i(LOG_TAG, "surface unmounted reason=$reason generation=$generation live=$liveInstances")
    publishState(false, reason, host.display?.displayId)
  }

  fun releaseAll(reason: String) {
    release(reason)
  }

  fun isFor(activity: Activity): Boolean = this.activity === activity

  /**
   * Paint the window itself with the app theme's surface. Called on main, on every theme change and
   * when the colour first arrives after the window exists.
   */
  fun setWindowBackground(color: Int) {
    windowBackground = color
    presentation?.window?.setBackgroundDrawable(ColorDrawable(color))
  }

  /**
   * Gboard takes over the whole screen with its extract editor in landscape on this device. RN's
   * `disableFullscreenUI` only sets IME_FLAG_NO_FULLSCREEN, which Gboard ignores;
   * IME_FLAG_NO_EXTRACT_UI is the flag it honours (thor-results/T1/M5/ime.txt shows both flags with
   * the extract view hidden).
   *
   * A tap is the only thing that repairs the IME client: the field can hold view focus from the
   * moment the window is created, and a tap on a focused field raises no focus event, so neither a
   * focus listener nor a field listener can tell that the keyboard was asked for. Taps are observed on
   * the window callback, which only wraps `dispatchTouchEvent` and never replaces a child listener.
   */
  private fun keepKeyboardInline(presentation: BottomPresentation): () -> Unit {
    val window = presentation.window ?: return {}
    val decorView = window.decorView
    // One deferred re-attempt per tap at most, and it dies with the window (L4).
    var pendingRepost: Runnable? = null

    val previousCallback = window.callback
    val touchCallback = object : Window.Callback by previousCallback {
      override fun dispatchTouchEvent(event: MotionEvent): Boolean {
        if (event.actionMasked == MotionEvent.ACTION_DOWN) {
          pendingRepost?.let(decorView::removeCallbacks)
          pendingRepost = requestKeyboard(decorView, event.x, event.y)
        }
        return previousCallback.dispatchTouchEvent(event)
      }
    }
    window.callback = touchCallback

    return {
      pendingRepost?.let(decorView::removeCallbacks)
      pendingRepost = null
      if (window.callback === touchCallback) window.callback = previousCallback
    }
  }

  /**
   * Starts the IME for the field the user just tapped, and for nothing else. Doing it on window or
   * view focus instead restarts the input connection when the keyboard is already up (which cancels a
   * composition) and when the app returns from the background (thor-results/P1.5-verify/E4-r1: the
   * IME replayed its unfinished composition outside the field).
   */
  private fun requestKeyboard(decorView: View, x: Float, y: Float): Runnable? {
    val root = decorView as? ViewGroup ?: return null
    val field = findFieldAt(root, x, y) ?: return null
    inlineIme.mark(field)
    var restarted = false
    fun attempt() {
      if (!field.isAttachedToWindow || !decorView.hasWindowFocus() || isKeyboardVisible(decorView) ||
        isComposing(field)) {
        return
      }
      val manager = field.context.getSystemService(InputMethodManager::class.java) ?: return
      if (!restarted) {
        restarted = true
        Log.i(LOG_TAG, "ime client claimed field=${field.javaClass.simpleName}")
        manager.restartInput(field)
      }
      manager.showSoftInput(field, InputMethodManager.SHOW_IMPLICIT)
    }
    attempt()
    // The tap can be what gives this window its focus, and restartInput switches the IME client on the
    // system service's own thread, so the show request in this same burst is sometimes rejected
    // (thor-results/P1.6-F1/attempts/diag-touch-ime-state.txt). One re-request after the current frame
    // covers that without a retry loop or a fixed delay. It is returned so the window can cancel it.
    val repost = Runnable { attempt() }
    decorView.post(repost)
    return repost
  }

  /**
   * Hit test for the tap target. This only asks "which field did the finger touch", which is what the
   * single repair has to be bound to; it neither configures other fields nor installs listeners.
   *
   * Zooming out the coordinates needs `view` to be a real descendant of `decorView`, and `getChildAt`
   * does not promise that: `ReactModalHostView` forwards `childCount`/`getChildAt` to its
   * `DialogRootViewGroup`, which lives in the modal's own window
   * (react-native/.../views/modal/ReactModalHostView.kt:163,165). Walking into it made
   * `offsetDescendantRectToMyCoords` throw "parameter must be a descendant of this view" on every tap
   * while an RN Modal was open (thor-results/P2-02/attempts/l7-cause.md). So the parent chain is
   * checked first and a node that does not lead back to this decor is skipped; the decor itself needs
   * no conversion because its bounds are already in its own coordinate space.
   */
  private fun findFieldAt(decorView: ViewGroup, x: Float, y: Float): EditText? {
    fun search(view: View): EditText? {
      if (!view.isShown) return null
      if (view !== decorView && !isDescendantOf(view, decorView)) return null
      val bounds = Rect(0, 0, view.width, view.height)
      if (view !== decorView) decorView.offsetDescendantRectToMyCoords(view, bounds)
      if (!bounds.contains(x.toInt(), y.toInt())) return null
      if (view is EditText) return view
      if (view !is ViewGroup) return null
      for (index in view.childCount - 1 downTo 0) {
        search(view.getChildAt(index))?.let { return it }
      }
      return null
    }
    return search(decorView)
  }

  /**
   * True when `view` is inside `ancestor`'s tree. The depth cap only guards against a corrupt parent
   * chain; a real view hierarchy is shallow.
   */
  private fun isDescendantOf(view: View, ancestor: ViewGroup): Boolean {
    var parent: Any? = view.parent
    var depth = 0
    while (parent is View && depth < MAX_PARENT_DEPTH) {
      if (parent === ancestor) return true
      parent = parent.parent
      depth += 1
    }
    return false
  }

  private fun isKeyboardVisible(decorView: View): Boolean =
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&
      decorView.rootWindowInsets?.isVisible(WindowInsets.Type.ime()) == true

  /**
   * Publishes this window's IME inset.
   *
   * `react-native-keyboard-controller` attaches its inset callback to the activity's content view,
   * so the keyboard a JS provider measures is the activity window's, not this one's. The bottom
   * screen has its own window and its own IME, so the measurement has to come from here.
   */
  private fun publishImeInsets(presentation: BottomPresentation, densityDpi: Int): () -> Unit {
    val content = presentation.window?.decorView?.findViewById<ViewGroup>(android.R.id.content)
      ?: return {}
    // Captured now, not read from the mutable field in the callback: a late callback from this
    // probe must report the epoch it was created for, or JS cannot tell it is stale (P2-02 review,
    // important 5). Using the pinned surface density keeps IME dp aligned with Yoga layout (P2-59).
    val probeGeneration = generation
    var lastBottom = -1
    // A zero-sized probe view instead of a listener on the decor view: replacing the window's own
    // insets listener would stop insets reaching the RN surface, and the public platform API does
    // not hand back the listener it replaced.
    val probe = View(presentation.context)
    probe.setOnApplyWindowInsetsListener { view, insets ->
      val bottom = WindowInsetsCompat.toWindowInsetsCompat(insets, view)
        .getInsets(WindowInsetsCompat.Type.ime()).bottom
      if (bottom != lastBottom) {
        lastBottom = bottom
        Log.i(LOG_TAG, "ime inset generation=$generation bottom=$bottom densityDpi=$densityDpi")
        publishImeInset(probeGeneration, bottom, densityDpi)
      }
      insets
    }
    content.addView(probe, ViewGroup.LayoutParams(0, 0))
    probe.requestApplyInsets()
    return {
      content.removeView(probe)
    }
  }

  private fun initialProps(display: BottomDisplayInfo): Bundle = Bundle().apply {
    putInt("displayId", display.displayId)
    putInt("widthPx", display.widthPx)
    putInt("heightPx", display.heightPx)
    putInt("densityDpi", display.densityDpi)
  }

  internal companion object {
    const val BOTTOM_SURFACE_NAME = "PaseoBottomScreen"

    /** Guards the ancestry walk against a corrupt parent chain; real view trees are far shallower. */
    private const val MAX_PARENT_DEPTH = 64
  }
}

/** A bottom screen paired with the platform display handle used to host it. */
internal class BottomDisplayInfo(
  val display: android.view.Display,
  val displayId: Int,
  val widthPx: Int,
  val heightPx: Int,
  val densityDpi: Int,
  /** Raw density reported by the bottom display before pinning to the host density, for logs. */
  val rawDensityDpi: Int = densityDpi,
) {
  fun target(): SurfaceTarget = SurfaceTarget(displayId, widthPx, heightPx, densityDpi)
}

/**
 * Density the bottom RN surface lays out with (P2-59).
 *
 * React Native Android resolves text measurement (`TextLayoutManager`), `PixelUtil`, scroll/touch
 * coordinates and `SafeAreaContext` against the process-global `DisplayMetricsHolder` (display 0),
 * while Fabric scales each surface's Yoga frames by that surface's own `pointScaleFactor`. Pinning
 * the bottom surface to the host density keeps both sides in one coordinate system instead of
 * following display-4 density changes (320 vs 369 on the Thor). Falls back to the bottom display's
 * own reading only when the host density is unavailable.
 */
internal fun resolveBottomSurfaceDensityDpi(
  hostDensityDpi: Int,
  displayDensityDpi: Int,
): Int = if (hostDensityDpi > 0) hostDensityDpi else displayDensityDpi

/**
 * Builds a context whose [Resources] stay pinned to [targetDensityDpi] while preserving the
 * Presentation's display-bound services (`WindowManager`, `InputMethodManager`), `display`, and
 * live `theme` (so DayNight switches still apply). Only `densityDpi` is overridden in the
 * [Configuration], leaving `uiMode` and `fontScale` inherited from the base context (P2-59).
 */
internal fun createPinnedDensityContext(
  baseContext: Context,
  targetDensityDpi: Int,
): Context {
  if (targetDensityDpi <= 0) return baseContext
  val densityOverride = Configuration().apply { densityDpi = targetDensityDpi }
  val densityContext = baseContext.createConfigurationContext(densityOverride)
  return object : ContextWrapper(baseContext) {
    override fun getResources(): Resources = densityContext.resources
  }
}

/** What a mounted surface was built for. */
internal data class SurfaceTarget(
  val displayId: Int,
  val widthPx: Int,
  val heightPx: Int,
  val densityDpi: Int,
)

/**
 * A mounted surface is only reused while the display, size and density it was built for still hold.
 * Anything else means the console is laid out for the wrong screen, so the surface is rebuilt.
 */
internal fun requiresRemount(current: SurfaceTarget?, next: SurfaceTarget): Boolean = current != next

/**
 * True when only the density moved.
 *
 * A display that has just been turned on reports a stale density for a few hundred milliseconds
 * (the Thor's bottom screen: 320dpi, then 369dpi — thor-results/P2-02/final/v3-round1-lid-opened.txt),
 * and remounting on that reading rebuilds the surface right after every lid cycle. This case waits
 * for the settled report instead.
 */
internal fun isDensityOnlyChange(current: SurfaceTarget, next: SurfaceTarget): Boolean =
  current.displayId == next.displayId &&
    current.widthPx == next.widthPx &&
    current.heightPx == next.heightPx &&
    current.densityDpi != next.densityDpi

/**
 * Whether a density-only mismatch should wait for the settled re-read or be acted on now.
 *
 * `pendingSettle` is the reading that started the wait, and `settleElapsed` is true only when this
 * pass is the deferred settle check firing. Unrelated syncs arriving before the 600ms timer expires
 * (e.g. `onActivityResumed` right after `onActivityStarted`) keep waiting instead of treating the
 * same transient reading as settled (P2-59). Once the timer fires (`settleElapsed == true`) and
 * sees the same reading again, it is not a transient and the surface is rebuilt instead of
 * rescheduling forever (P2-02 review, blocker).
 */
internal fun shouldWaitForSettledDensity(
  current: SurfaceTarget?,
  next: SurfaceTarget,
  pendingSettle: SurfaceTarget?,
  settleElapsed: Boolean,
): Boolean {
  if (current == null || !requiresRemount(current, next)) return false
  if (!isDensityOnlyChange(current, next)) return false
  return !(settleElapsed && pendingSettle == next)
}

/** Size of the bottom surface in device pixels, published together with the surface epoch. */
internal data class BottomSurfaceMetrics(
  val generation: Int,
  val widthPx: Int,
  val heightPx: Int,
  val densityDpi: Int,
) {
  fun toJsMap(): Map<String, Any> = mapOf(
    "generation" to generation,
    "widthPx" to widthPx,
    "heightPx" to heightPx,
    "densityDpi" to densityDpi,
  )
}

/**
 * Last keyboard height measured in the bottom window, together with the epoch it belongs to.
 *
 * Readings from a window that no longer exists are rejected here, at the cache, not only in JS: a
 * stale value would otherwise be baked into the next snapshot and resurrect a keyboard height
 * nobody measured (P2-02 review, important 3).
 */
internal class ImeInsetCache {
  var bottomPx: Int = 0
    private set
  var densityDpi: Int = 0
    private set
  var generation: Int = 0
    private set

  /** Returns false when the reading belongs to a previous window, leaving the cache untouched. */
  fun accept(generation: Int, bottomPx: Int, densityDpi: Int, currentGeneration: Int): Boolean {
    if (generation != currentGeneration) return false
    this.generation = generation
    this.bottomPx = bottomPx
    this.densityDpi = densityDpi
    return true
  }

  fun toJsMap(): Map<String, Any> = mapOf(
    "generation" to generation,
    "bottomPx" to bottomPx,
    "densityDpi" to densityDpi,
  )
}
