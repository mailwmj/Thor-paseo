package sh.paseo.dualdisplay

import android.content.Context
import android.speech.SpeechRecognizer

/**
 * The parts of the phone's speech recognizer that JS has an opinion about (P2-16).
 *
 * Kept separate from [SpeechRecognition] on purpose: the codes and the language rule are the whole
 * contract with JS, and they are decided here without a `SpeechRecognizer` instance, so they can be
 * asserted on the JVM.
 */
internal object SpeechRecognitionSupport {
  /** There is no recognition service on this device. */
  const val NO_SERVICE = "no-service"

  /** `RECORD_AUDIO` was refused, so nothing could be recorded. */
  const val PERMISSION_DENIED = "permission-denied"

  /** The engine heard nothing worth a result. */
  const val NO_SPEECH = "no-speech"

  /** The engine could not reach its online service. */
  const val NETWORK = "network"

  /** The engine was cancelled from outside; JS ends the session without a message. */
  const val INTERRUPTED = "interrupted"

  /** The recording itself failed. */
  const val AUDIO = "audio"

  /** A recognizer was already listening; this session was not started. */
  const val BUSY = "busy"

  /** Anything the engine reported that JS has no separate message for. */
  const val UNKNOWN = "unknown"

  fun isAvailable(context: Context): Boolean = SpeechRecognizer.isRecognitionAvailable(context)

  /**
   * The language the recognizer is asked for: the caller's tag when it named one, otherwise the
   * system's own. A blank tag is not a language, so it falls back like a missing one.
   */
  fun languageTag(requested: String?, system: String): String {
    val trimmed = requested?.trim()
    return if (trimmed.isNullOrEmpty()) system else trimmed
  }

  /** Android's `SpeechRecognizer.ERROR_*` as the one code JS shows a toast for. */
  fun errorCode(error: Int): String = when (error) {
    // The app or another app ended the session from outside (backgrounding, another recorder taking
    // the microphone). That is not a failure the user has to read about.
    SpeechRecognizer.ERROR_CLIENT -> INTERRUPTED
    SpeechRecognizer.ERROR_SPEECH_TIMEOUT, SpeechRecognizer.ERROR_NO_MATCH -> NO_SPEECH
    SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> NETWORK
    SpeechRecognizer.ERROR_AUDIO -> AUDIO
    SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> PERMISSION_DENIED
    SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> BUSY
    else -> UNKNOWN
  }
}
