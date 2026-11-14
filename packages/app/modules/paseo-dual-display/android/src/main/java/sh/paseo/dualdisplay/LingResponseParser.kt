package sh.paseo.dualdisplay

internal object LingResponseParser {
  fun partial(content: String): String? {
    val text = content.trim()
    val upper = text.uppercase()
    if (text.isEmpty() || listOf("NONE", "LANG:", "ORIGINAL:", "TRANSLATION:").any { it.startsWith(upper) }) return null
    if (upper.startsWith("LANG:") && !upper.contains("ORIGINAL:")) return null
    return parse(text).takeIf { it.isNotBlank() }
  }

  fun parse(content: String): String {
    val text = content.trim()
    val lines = text.lines().map { it.trim() }
    val original = lines.firstOrNull { it.startsWith("ORIGINAL:", true) }
    val result = when {
      original != null -> original.substringAfter(':').trim()
      lines.any { it.startsWith("LANG:", true) || it.startsWith("TRANSLATION:", true) } -> ""
      else -> text
    }
    return result.takeUnless { it.equals("NONE", true) } ?: ""
  }
}
