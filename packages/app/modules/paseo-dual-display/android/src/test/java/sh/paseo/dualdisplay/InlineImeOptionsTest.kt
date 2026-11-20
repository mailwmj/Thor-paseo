package sh.paseo.dualdisplay

import android.view.inputmethod.EditorInfo
import org.junit.Assert.assertEquals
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
}
