package sh.paseo.dualdisplay

import android.app.Activity
import android.os.Bundle
import android.util.Log
import android.view.View
import android.view.MotionEvent
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import com.facebook.react.ReactApplication
import com.facebook.react.interfaces.fabric.ReactSurface

/**
 * Owns the one and only bottom-screen surface. A [ReactSurface] binds its view exactly once, so
 * mounting again creates a new surface and stops plus detaches the previous one.
 */
internal class BottomScreenHost(
  private val activity: Activity,
  private val publishState: (mounted: Boolean, reason: String, displayId: Int?) -> Unit,
  private val onWindowCreated: (android.view.Window) -> Unit = {},
  private val onWindowDestroyed: (android.view.Window) -> Unit = {},
) {
  private var presentation: BottomPresentation? = null
  private var surface: ReactSurface? = null
  private var nextInstanceId = 1
  private var liveInstances = 0

  fun mount(display: BottomDisplayInfo): Boolean {
    if (presentation != null) return false
    val reactHost = (activity.application as? ReactApplication)?.reactHost ?: run {
      Log.w(LOG_TAG, "surface skipped reason=no-react-host")
      return false
    }
    val instanceId = nextInstanceId++
    val host = BottomPresentation(activity, display.display)
    val created = reactHost.createSurface(host.context, BOTTOM_SURFACE_NAME, initialProps(display))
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
    keepKeyboardInline(host)
    presentation = host
    surface = created
    liveInstances += 1
    host.setOnDismissListener {
      if (presentation === host) {
        release(reason = "presentation-dismissed")
      }
    }
    host.show()
    host.window?.let(onWindowCreated)
    created.start()
    Log.i(LOG_TAG, "surface mounted id=$instanceId live=$liveInstances displayId=${display.displayId}")
    publishState(true, "mounted", display.displayId)
    return true
  }

  fun unmount(reason: String) {
    release(reason)
  }

  private fun release(reason: String) {
    val host = presentation ?: return
    val created = surface
    presentation = null
    surface = null
    // Stop before detach: the surface must unmount its shadow tree while the view still exists.
    created?.stop()
    created?.detach()
    host.window?.let(onWindowDestroyed)
    if (host.isShowing) host.dismiss()
    liveInstances -= 1
    Log.i(LOG_TAG, "surface unmounted reason=$reason live=$liveInstances")
    publishState(false, reason, host.display?.displayId)
  }

  fun releaseAll(reason: String) {
    release(reason)
  }

  fun isFor(activity: Activity): Boolean = this.activity === activity

  /**
   * Gboard takes over the whole screen with its extract editor in landscape on this device. RN's
   * `disableFullscreenUI` only sets IME_FLAG_NO_FULLSCREEN, which Gboard ignores;
   * IME_FLAG_NO_EXTRACT_UI is the flag it honours (thor-results/T1/M5/ime.txt shows both flags with
   * the extract view hidden).
   */
  private fun keepKeyboardInline(presentation: BottomPresentation) {
    val decorView = presentation.window?.decorView ?: return
    val observer = decorView.viewTreeObserver
    observer.addOnGlobalFocusChangeListener { _, focused ->
      if (focused !is EditText) return@addOnGlobalFocusChangeListener
      markNoExtractUi(focused)
      claimImeClient(decorView)
    }
    observer.addOnWindowFocusChangeListener { claimImeClient(decorView) }
    // A field that already exists when the surface first lays out is marked before any tap, so the
    // IME never reads the options too early.
    observer.addOnPreDrawListener(object : ViewTreeObserver.OnPreDrawListener {
      override fun onPreDraw(): Boolean {
        if (!observer.isAlive) return true
        if (markNoExtractUi(decorView)) observer.removeOnPreDrawListener(this)
        return true
      }
    })
  }

  /**
   * The IME service only accepts a showSoftInput request from the window it currently serves, and a
   * field can take view focus before this window has window focus. When that happens the input is
   * never started for this window and the tap that asks for the keyboard is dropped (logcat:
   * "Ignoring showSoftInput of uid ..."). Restarting the input once the window and the field both
   * have focus makes this window the IME client.
   */
  private fun claimImeClient(decorView: View, showKeyboard: Boolean = false) {
    if (!decorView.hasWindowFocus()) return
    val focused = decorView.findFocus() as? EditText ?: return
    markNoExtractUi(focused)
    val manager = focused.context.getSystemService(InputMethodManager::class.java) ?: return
    Log.i(LOG_TAG, "ime client claimed field=${focused.javaClass.simpleName} show=$showKeyboard")
    // Both calls are synchronous on purpose: the keyboard request that follows this tap is only
    // accepted while this window is the IME's client.
    manager.restartInput(focused)
    if (showKeyboard) manager.showSoftInput(focused, InputMethodManager.SHOW_IMPLICIT)
  }

  /** Marks every text field in the subtree and reports whether one was found. */
  private fun markNoExtractUi(view: View): Boolean {
    if (view is EditText) {
      val options = view.imeOptions or EditorInfo.IME_FLAG_NO_EXTRACT_UI
      if (view.imeOptions != options) {
        view.imeOptions = options
        Log.i(LOG_TAG, "ime no-extract applied field=${view.javaClass.simpleName}")
      }
      // Tapping a field that already has focus does not start input again, so a tap after the top
      // window took the IME client would be dropped. Claim the client before the tap is handled.
      view.setOnTouchListener { _: View, event: MotionEvent ->
        if (event.actionMasked == MotionEvent.ACTION_DOWN) claimImeClient(view.rootView, true)
        false
      }
      return true
    }
    if (view !is ViewGroup) return false
    var patched = false
    for (index in 0 until view.childCount) {
      patched = markNoExtractUi(view.getChildAt(index)) or patched
    }
    return patched
  }

  private fun initialProps(display: BottomDisplayInfo): Bundle = Bundle().apply {
    putInt("displayId", display.displayId)
    putInt("widthPx", display.widthPx)
    putInt("heightPx", display.heightPx)
    putInt("densityDpi", display.densityDpi)
  }

  internal companion object {
    const val BOTTOM_SURFACE_NAME = "PaseoBottomScreen"
  }
}

/** A bottom screen paired with the platform display handle used to host it. */
internal class BottomDisplayInfo(
  val display: android.view.Display,
  val displayId: Int,
  val widthPx: Int,
  val heightPx: Int,
  val densityDpi: Int,
)
