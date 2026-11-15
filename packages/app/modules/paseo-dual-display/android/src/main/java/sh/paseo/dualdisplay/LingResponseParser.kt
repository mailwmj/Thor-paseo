package sh.paseo.dualdisplay

internal object LingResponseParser {
  private val LANGUAGE_NAMES = listOf(
    "CHINESE",
    "MANDARIN",
    "CANTONESE",
    "ENGLISH",
    "JAPANESE",
    "KOREAN",
    "FRENCH",
    "GERMAN",
    "SPANISH",
    "PORTUGUESE",
    "RUSSIAN",
    "ARABIC",
    "普通话",
    "中国话",
    "中文",
    "汉语",
    "国语",
    "粤语",
    "英文",
    "英语",
    "日文",
    "日语",
    "韩文",
    "韩语",
    "法文",
    "法语",
    "德文",
    "德语",
    "西班牙语",
    "葡萄牙语",
    "俄文",
    "俄语",
    "阿拉伯语",
  )

  private val PROTOCOL_TOKENS = listOf("NONE", "LANG:", "LANGUAGE:", "ORIGINAL:", "TRANSLATION:")

  private val JOINED_LANGUAGE_NAMES = LANGUAGE_NAMES.joinToString("|") { Regex.escape(it) }

  private val LEADING_LANGUAGE_PATTERN = Regex(
    pattern =
      "^(?:[\\[(【（]\\s*(?:$JOINED_LANGUAGE_NAMES)\\s*[\\])】）](?:$|\\s*[:：\\-—–]?\\s*|\\s*)|(?:$JOINED_LANGUAGE_NAMES)(?:$|\\s*[:：]\\s*|\\s+[\\-—–]\\s+|\\s+))",
    option = RegexOption.IGNORE_CASE,
  )

  private val LEADING_ORIGINAL_PATTERN =
    Regex("^ORIGINAL\\s*[:：]\\s*", RegexOption.IGNORE_CASE)

  private val PROTOCOL_LINE_PATTERN =
    Regex("^(?:LANG|LANGUAGE|TRANSLATION)\\s*[:：].*", RegexOption.IGNORE_CASE)

  fun partial(content: String): String? {
    val text = content.trim()
    if (text.isEmpty()) return null
    val parsed = parse(text)
    if (parsed.isEmpty()) return null
    if (isPotentialLeadingMarkerPrefix(parsed)) return null
    return parsed
  }

  fun parse(content: String): String {
    val text = content.replace("\r\n", "\n").trim()
    if (text.isEmpty()) return ""
    val lines = text.lines().map { it.trim() }
    val originalIndex = lines.indexOfFirst { LEADING_ORIGINAL_PATTERN.containsMatchIn(it) }
    val extracted =
      if (originalIndex >= 0) {
        val afterOriginal = lines.drop(originalIndex)
        (listOf(afterOriginal.first().replaceFirst(LEADING_ORIGINAL_PATTERN, "").trimStart()) +
          afterOriginal.drop(1).takeWhile { !PROTOCOL_LINE_PATTERN.matches(it) })
          .joinToString("\n")
      } else {
        lines.filterNot { PROTOCOL_LINE_PATTERN.matches(it) }.joinToString("\n")
      }
    val cleaned = stripLeadingPrefixes(extracted)
    return cleaned.takeUnless { it.equals("NONE", ignoreCase = true) } ?: ""
  }

  private fun stripLeadingPrefixes(input: String): String {
    var current = input.trim()
    while (current.isNotEmpty()) {
      val next = when {
        LEADING_ORIGINAL_PATTERN.containsMatchIn(current) ->
          current.replaceFirst(LEADING_ORIGINAL_PATTERN, "").trimStart()
        LEADING_LANGUAGE_PATTERN.containsMatchIn(current) ->
          current.replaceFirst(LEADING_LANGUAGE_PATTERN, "").trimStart()
        else -> break
      }
      if (next == current) break
      current = next
    }
    return current.trim()
  }

  private fun isPotentialLeadingMarkerPrefix(candidate: String): Boolean {
    val upper = candidate.uppercase()
    if (PROTOCOL_TOKENS.any { it.startsWith(upper) }) return true
    val bare = candidate.trimStart('[', '(', '【', '（', ' ').uppercase()
    if (bare.isEmpty()) return true
    return LANGUAGE_NAMES.any { it.uppercase().startsWith(bare) }
  }
}

internal data class LingStreamAccumulatorStats(
  val text: String?,
  val rawChars: Int,
  val parsedChars: Int,
  val chunks: Int,
)

/** Tracks per-segment SSE chunk counts and raw vs parsed character totals without logging content. */
internal class LingSseAccumulator {
  private val content = StringBuilder()
  var lastPartial: String = ""
    private set
  var chunks: Int = 0
    private set

  fun onChunk() {
    chunks += 1
  }

  fun onDelta(delta: String): String? {
    if (delta.isEmpty()) return null
    content.append(delta)
    val partial = LingResponseParser.partial(content.toString())
    if (!partial.isNullOrBlank() && partial != lastPartial) {
      lastPartial = partial
      return partial
    }
    return null
  }

  fun finish(aborted: Boolean = false): LingStreamAccumulatorStats {
    val raw = content.toString()
    val parsed = if (aborted) {
      null
    } else {
      LingResponseParser.parse(raw).ifBlank { lastPartial }.takeIf { it.isNotBlank() }
    }
    return LingStreamAccumulatorStats(
      text = parsed,
      rawChars = raw.length,
      parsedChars = parsed?.length ?: 0,
      chunks = chunks,
    )
  }
}

internal fun formatLingRequestEndLog(
  segmentIndex: Int,
  endMs: Long,
  durMs: Long,
  status: String,
  hasResult: Boolean,
  rawChars: Int,
  parsedChars: Int,
  chunks: Int,
): String =
  "ling seg=$segmentIndex event=request-end t=${endMs}ms durMs=$durMs " +
    "status=$status hasResult=$hasResult rawChars=$rawChars parsedChars=$parsedChars chunks=$chunks"
