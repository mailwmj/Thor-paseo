package sh.paseo.dualdisplay

import android.view.inputmethod.EditorInfo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class InlineImeOptionsTest {
  @Test
  fun `adds both inline flags without changing other options`() {
    val original = EditorInfo.IME_ACTION_SEARCH or EditorInfo.IME_FLAG_NO_ENTER_ACTION
    val expected = original or EditorInfo.IME_FLAG_NO_FULLSCREEN or EditorInfo.IME_FLAG_NO_EXTRACT_UI
    assertEquals(expected, inlineImeOptions(original))
  }

  @Test
  fun `preserves existing flags and is idempotent`() {
    val original = EditorInfo.IME_ACTION_SEND or EditorInfo.IME_FLAG_NO_FULLSCREEN
    val result = inlineImeOptions(original)
    assertEquals(original or EditorInfo.IME_FLAG_NO_EXTRACT_UI, result)
    assertEquals(result, inlineImeOptions(result))
  }

  @Test
  fun `restart only when changed and active without composition`() {
    for (changed in listOf(false, true)) {
      for (active in listOf(false, true)) {
        for (composing in listOf(false, true)) {
          assertEquals(changed && active && !composing, shouldRestartInlineIme(changed, active, composing))
        }
      }
    }
    assertTrue(shouldRestartInlineIme(true, true, false))
    assertFalse(shouldRestartInlineIme(true, true, true))
  }

  @Test
  fun `restoration preserves current options and flags RN set after a reset`() {
    val noFull = EditorInfo.IME_FLAG_NO_FULLSCREEN
    val noExtract = EditorInfo.IME_FLAG_NO_EXTRACT_UI
    val initial = EditorInfo.IME_ACTION_SEARCH
    val added = inlineImeAddedFlags(initial, 0)
    assertEquals(noFull or noExtract, added)
    val rnUpdate = EditorInfo.IME_ACTION_SEND or noFull
    assertEquals(rnUpdate, restoreInlineImeOptions(rnUpdate, inlineImeAddedFlags(rnUpdate, added)))
    val updatedAdded = inlineImeAddedFlags(rnUpdate, added)
    assertEquals(noExtract, updatedAdded)
    assertEquals(rnUpdate, restoreInlineImeOptions(inlineImeOptions(rnUpdate), updatedAdded))
    val changedAction = EditorInfo.IME_ACTION_DONE or noFull or noExtract
    assertEquals(EditorInfo.IME_ACTION_DONE or noFull, restoreInlineImeOptions(changedAction, updatedAdded))
    // The original editor already had NO_EXTRACT_UI; RN then rewrites the options with NO_FULLSCREEN.
    val addedToExtract = inlineImeAddedFlags(initial or noExtract, 0)
    assertEquals(noFull, addedToExtract)
    assertEquals(rnUpdate, restoreInlineImeOptions(rnUpdate, inlineImeAddedFlags(rnUpdate, addedToExtract)))
  }
}
