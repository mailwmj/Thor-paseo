package sh.paseo.dualdisplay

import android.app.Activity
import android.os.Bundle
import android.util.Log
import android.view.ViewGroup
import com.facebook.react.ReactApplication
import com.facebook.react.interfaces.fabric.ReactSurface

/**
 * Owns the one and only bottom-screen surface. A [ReactSurface] binds its view exactly once, so
 * every remount creates a new surface and stops plus detaches the previous one.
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
  private var mountedDisplay: BottomDisplayInfo? = null
  private var focusable = false

  fun mount(display: BottomDisplayInfo, focusable: Boolean = this.focusable): Boolean {
    if (presentation != null) return false
    this.focusable = focusable
    this.mountedDisplay = display
    val reactHost = (activity.application as? ReactApplication)?.reactHost ?: run {
      Log.w(LOG_TAG, "surface skipped reason=no-react-host")
      return false
    }
    val instanceId = nextInstanceId++
    val host = BottomPresentation(activity, display.display, focusable)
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

  /** Recreates the window so it gains or loses focus; window focus cannot be moved in place. */
  fun remount(focusable: Boolean, reason: String) {
    val display = mountedDisplay ?: return
    release(reason)
    mount(display, focusable)
  }

  /** The live presentation window, or null when nothing is mounted. */
  val bottomWindow: android.view.Window?
    get() = presentation?.window

  fun releaseAll(reason: String) {
    release(reason)
  }

  fun isFor(activity: Activity): Boolean = this.activity === activity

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
