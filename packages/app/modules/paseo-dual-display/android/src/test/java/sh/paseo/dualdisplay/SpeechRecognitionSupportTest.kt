package sh.paseo.dualdisplay

import android.speech.SpeechRecognizer
import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * The two rules JS depends on: which language the engine is asked for, and which one code an engine
 * error becomes. Neither needs a `SpeechRecognizer` instance.
 */
class SpeechRecognitionSupportTest {
  @Test
  fun `an explicit language wins over the system one`() {
    assertEquals("en-US", SpeechRecognitionSupport.languageTag("en-US", "zh-CN"))
  }

  @Test
  fun `no language follows the system`() {
    assertEquals("zh-CN", SpeechRecognitionSupport.languageTag(null, "zh-CN"))
  }

  @Test
  fun `a blank language follows the system`() {
    assertEquals("zh-CN", SpeechRecognitionSupport.languageTag("  ", "zh-CN"))
  }

  @Test
  fun `a trimmed language keeps its tag`() {
    assertEquals("zh-CN", SpeechRecognitionSupport.languageTag(" zh-CN ", "en-US"))
  }

  @Test
  fun `hearing nothing is its own code`() {
    assertEquals(
      SpeechRecognitionSupport.NO_SPEECH,
      SpeechRecognitionSupport.errorCode(SpeechRecognizer.ERROR_NO_MATCH),
    )
    assertEquals(
      SpeechRecognitionSupport.NO_SPEECH,
      SpeechRecognitionSupport.errorCode(SpeechRecognizer.ERROR_SPEECH_TIMEOUT),
    )
  }

  @Test
  fun `an unreachable service is the network code, not a crash`() {
    assertEquals(
      SpeechRecognitionSupport.NETWORK,
      SpeechRecognitionSupport.errorCode(SpeechRecognizer.ERROR_NETWORK),
    )
    assertEquals(
      SpeechRecognitionSupport.NETWORK,
      SpeechRecognitionSupport.errorCode(SpeechRecognizer.ERROR_NETWORK_TIMEOUT),
    )
  }

  @Test
  fun `a refused permission keeps its own code`() {
    assertEquals(
      SpeechRecognitionSupport.PERMISSION_DENIED,
      SpeechRecognitionSupport.errorCode(SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS),
    )
  }

  @Test
  fun `an interrupted session has its own code so JS can stay quiet`() {
    assertEquals(
      SpeechRecognitionSupport.INTERRUPTED,
      SpeechRecognitionSupport.errorCode(SpeechRecognizer.ERROR_CLIENT),
    )
  }

  @Test
  fun `a second start while listening is busy`() {
    assertEquals(
      SpeechRecognitionSupport.BUSY,
      SpeechRecognitionSupport.errorCode(SpeechRecognizer.ERROR_RECOGNIZER_BUSY),
    )
  }

  @Test
  fun `an unknown engine error keeps Android's number out of the code`() {
    assertEquals(SpeechRecognitionSupport.UNKNOWN, SpeechRecognitionSupport.errorCode(-1))
  }
}
