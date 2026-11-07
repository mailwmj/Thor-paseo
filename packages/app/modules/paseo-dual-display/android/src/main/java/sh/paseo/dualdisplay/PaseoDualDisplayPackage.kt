package sh.paseo.dualdisplay

import android.app.Activity
import android.content.Context
import android.os.Bundle
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener

/**
 * Bridges the activity lifecycle to the module so the bottom surface follows the live activity
 * across recreation, and is torn down before the activity goes away.
 */
class PaseoDualDisplayPackage : Package {
  override fun createReactActivityLifecycleListeners(activityContext: Context): List<ReactActivityLifecycleListener> = listOf(
    object : ReactActivityLifecycleListener {
      override fun onCreate(activity: Activity, savedInstanceState: Bundle?) = attach(activity)

      override fun onResume(activity: Activity) = attach(activity)

      override fun onDestroy(activity: Activity) {
        DualScreenSession.module?.onActivityDestroyed(activity)
      }
    }
  )

  private fun attach(activity: Activity) {
    DualScreenSession.module?.onActivityResumed(activity)
  }
}

internal object DualScreenSession {
  @Volatile
  var module: PaseoDualDisplayModule? = null
}
