package sh.paseo.dualdisplay

import android.view.ViewTreeObserver
import android.view.Window
import android.view.inputmethod.EditorInfo
import android.widget.EditText
import java.util.WeakHashMap

internal fun inlineImeOptions(options: Int): Int =
  options or EditorInfo.IME_FLAG_NO_FULLSCREEN or EditorInfo.IME_FLAG_NO_EXTRACT_UI

internal fun markInlineIme(field: EditText) {
  val options = inlineImeOptions(field.imeOptions)
  if (field.imeOptions != options) field.imeOptions = options
}

/** Observes one window while the bottom screen is in use. */
internal class InlineImeWindow {
  private var window: Window? = null
  private var listener: ViewTreeObserver.OnGlobalFocusChangeListener? = null
  private val originalFlags = WeakHashMap<EditText, Int>()

  private fun mark(field: EditText) {
    if (!originalFlags.containsKey(field)) {
      originalFlags[field] = field.imeOptions and INLINE_FLAGS
    }
    markInlineIme(field)
  }

  fun update(target: Window?) {
    if (window === target) return
    release()
    if (target == null) return
    val decor = target.decorView
    val focusListener = ViewTreeObserver.OnGlobalFocusChangeListener { _, focused ->
      (focused as? EditText)?.let(::mark)
    }
    decor.viewTreeObserver.addOnGlobalFocusChangeListener(focusListener)
    (decor.findFocus() as? EditText)?.let(::mark)
    window = target
    listener = focusListener
  }

  fun release() {
    val decor = window?.decorView
    val focusListener = listener
    if (decor != null && focusListener != null && decor.viewTreeObserver.isAlive) {
      decor.viewTreeObserver.removeOnGlobalFocusChangeListener(focusListener)
    }
    originalFlags.forEach { (field, flags) ->
      field.imeOptions = (field.imeOptions and INLINE_FLAGS.inv()) or flags
    }
    originalFlags.clear()
    window = null
    listener = null
  }

  private companion object {
    const val INLINE_FLAGS = EditorInfo.IME_FLAG_NO_FULLSCREEN or EditorInfo.IME_FLAG_NO_EXTRACT_UI
  }
}
