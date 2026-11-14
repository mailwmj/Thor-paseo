package sh.paseo.dualdisplay

/**
 * Speech error codes shared by the Ling recorder and the JS bridge.
 *
 * The name remains stable for the existing native/JS contract; this object no longer wraps Android's
 * system `SpeechRecognizer`.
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

}
