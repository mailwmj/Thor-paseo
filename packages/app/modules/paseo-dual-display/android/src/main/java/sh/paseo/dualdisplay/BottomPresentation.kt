package sh.paseo.dualdisplay

import android.app.Presentation
import android.content.Context
import android.graphics.drawable.ColorDrawable
import android.os.Bundle
import android.view.Display
import android.view.View
import android.view.WindowManager

/**
 * The bottom screen window. It is focusable from creation, so the IME opens on this screen and
 * hardware keys follow the screen that was touched last.
 */
internal class BottomPresentation(
  context: Context,
  display: Display,
  /**
   * THOR(bottom-theme): the app theme's surface. The window's own background comes from the
   * activity theme, which is `DayNight` and therefore follows the *system*: with a light system and
   * a dark app theme every pixel the React tree leaves unpainted is white. Null keeps the theme's.
   */
  private val backgroundColor: Int?,
) : Presentation(context, display) {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    setCancelable(false)
    backgroundColor?.let { color ->
      window?.setBackgroundDrawable(ColorDrawable(color))
    }
    window?.apply {
      // THOR(bottom-ime): The dock owns the IME lift; Android must not pan or resize it too.
      setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING)
      addFlags(
        WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
          WindowManager.LayoutParams.FLAG_FULLSCREEN,
      )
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
