package sh.paseo.dualdisplay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class LingResponseParserTest {
  @Test fun `accepts Ling's plain transcription`() {
    assertEquals("这是一句测试。", LingResponseParser.parse("这是一句测试。"))
  }

  @Test fun `accepts labelled transcription and ignores silence`() {
    assertEquals("你好。", LingResponseParser.parse("LANG: zh\nORIGINAL: 你好。"))
    assertEquals("", LingResponseParser.parse("LANG: zh\nORIGINAL: NONE"))
    assertEquals("", LingResponseParser.parse("LANG: zh"))
    assertEquals("", LingResponseParser.parse("NONE"))
    assertEquals("", LingResponseParser.parse("   "))
  }

  @Test fun `partial text hides incomplete protocol labels and silence`() {
    assertNull(LingResponseParser.partial("ORIG"))
    assertNull(LingResponseParser.partial("LANG: zh\nORIG"))
    assertNull(LingResponseParser.partial("NO"))
    assertEquals("你好", LingResponseParser.partial("你好"))
    assertEquals("你好", LingResponseParser.partial("LANG: zh\nORIGINAL: 你好"))
  }
}
