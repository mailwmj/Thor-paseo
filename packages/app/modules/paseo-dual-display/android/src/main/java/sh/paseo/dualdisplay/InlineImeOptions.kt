package sh.paseo.dualdisplay

import android.view.ViewTreeObserver
import android.view.Window
import android.view.inputmethod.BaseInputConnection
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import java.util.WeakHashMap

private const val INLINE_FLAGS =
  EditorInfo.IME_FLAG_NO_FULLSCREEN or EditorInfo.IME_FLAG_NO_EXTRACT_UI

internal fun inlineImeOptions(options: Int): Int = options or INLINE_FLAGS

internal fun shouldRestartInlineIme(changed: Boolean, active: Boolean, composing: Boolean): Boolean =
  changed && active && !composing

// RN replaces the whole imeOptions value when its props change. A missing owned bit shows that
// replacement occurred; treat bits now present as RN's before adding our flags again.
internal fun inlineImeAddedFlags(options: Int, previouslyAdded: Int): Int {
  val stillOwned = if ((options and previouslyAdded) == previouslyAdded) previouslyAdded else 0
  return stillOwned or (INLINE_FLAGS and options.inv())
}

internal fun restoreInlineImeOptions(options: Int, added: Int): Int = options and added.inv()

internal fun isComposing(field: EditText): Boolean =
  BaseInputConnection.getComposingSpanStart(field.text) != -1

/** Observes one window while the bottom screen is in use. */
internal class InlineImeWindow {
  private var window: Window? = null
  private var focusListener: ViewTreeObserver.OnGlobalFocusChangeListener? = null
  private var windowFocusListener: ViewTreeObserver.OnWindowFocusChangeListener? = null
  private val addedFlags = WeakHashMap<EditText, Int>()

  fun mark(field: EditText) {
    // Leave the options unchanged so a later focus event can both add them and restart the client.
    val composing = isComposing(field)
    if (composing) return
    val original = field.imeOptions
    val options = inlineImeOptions(original)
    addedFlags[field] = inlineImeAddedFlags(original, addedFlags[field] ?: 0)
    if (options == original) return
    field.imeOptions = options
    val imm = field.context.getSystemService(InputMethodManager::class.java)
    if (imm != null && shouldRestartInlineIme(true, imm.isActive(field), composing)) {
      imm.restartInput(field)
    }
  }

  fun update(target: Window?) {
    if (window === target) return
    release()
    if (target == null) return
    val decor = target.decorView
    val onFocus = ViewTreeObserver.OnGlobalFocusChangeListener { _, focused ->
      (focused as? EditText)?.let(::mark)
    }
    val onWindowFocus = ViewTreeObserver.OnWindowFocusChangeListener { focused ->
      if (focused) (decor.findFocus() as? EditText)?.let(::mark)
    }
    decor.viewTreeObserver.addOnGlobalFocusChangeListener(onFocus)
    decor.viewTreeObserver.addOnWindowFocusChangeListener(onWindowFocus)
    window = target
    focusListener = onFocus
    windowFocusListener = onWindowFocus
    (decor.findFocus() as? EditText)?.let(::mark)
  }

  fun release() {
    val decor = window?.decorView
    if (decor != null && decor.viewTreeObserver.isAlive) {
      focusListener?.let(decor.viewTreeObserver::removeOnGlobalFocusChangeListener)
      windowFocusListener?.let(decor.viewTreeObserver::removeOnWindowFocusChangeListener)
    }
    addedFlags.forEach { (field, added) ->
      val current = field.imeOptions
      field.imeOptions = restoreInlineImeOptions(current, inlineImeAddedFlags(current, added))
    }
    addedFlags.clear()
    window = null
    focusListener = null
    windowFocusListener = null
  }
}
