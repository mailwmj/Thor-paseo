package sh.paseo.dualdisplay

import android.app.Presentation
import android.content.Context
import android.os.Bundle
import android.view.Display
import android.view.View
import android.view.WindowManager

/**
 * The bottom screen window. The flags mirror what DraStic, Azahar and melonDS use on the Thor
 * (see thor-results/T0/G-*-windows.txt): the presentation never takes focus, so hardware keys keep
 * reaching the activity, and touching it does not steal input from the top screen.
 */
internal class BottomPresentation(
  context: Context,
  display: Display,
  private val focusable: Boolean,
) : Presentation(context, display) {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    setCancelable(false)
    window?.apply {
      addFlags(
        WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
          WindowManager.LayoutParams.FLAG_FULLSCREEN,
      )
      if (!focusable) addFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE)
      // Without this the bottom screen keeps the ~70px navigation bar reserved by the firmware.
      decorView.systemUiVisibility =
        View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or
        View.SYSTEM_UI_FLAG_FULLSCREEN or
        View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or
        View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
        View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or
        View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
    }
  }
}
