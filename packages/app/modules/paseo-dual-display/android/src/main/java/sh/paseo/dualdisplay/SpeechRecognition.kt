package sh.paseo.dualdisplay

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.util.Log
import java.util.Locale

/**
 * One push-to-talk session with the phone's own recognizer (P2-16).
 *
 * The lower screen's mic and a held X both talk into the box the user is typing in, so this class
 * only reports what was heard — where the words go is JS's decision. A session lives exactly as long
 * as the press does: the engine is created on start and destroyed when the session ends, so the
 * microphone is never held open between presses.
 *
 * Main thread only, both ways: `SpeechRecognizer` must be created and driven from the main thread,
 * and its callbacks arrive there.
 */
internal class SpeechRecognition(
  private val context: Context,
  private val handlers: Handlers,
) : RecognitionListener {
  interface Handlers {
    fun partial(text: String)
    fun result(text: String)

    /** `code` is one of [SpeechRecognitionSupport]'s; `detail` keeps Android's own word for it. */
    fun error(code: String, detail: String)

    /**
     * Always the last callback of a session. `RecognitionListener` has no end callback of its own, so
     * this is emitted where the session is torn down, after a result or an error.
     */
    fun end()
  }

  private var recognizer: SpeechRecognizer? = null
  /** Main thread, like everything `SpeechRecognizer` touches. */
  private val mainHandler = Handler(Looper.getMainLooper())
  /** Deadline armed by [stop]; an engine that never answers would keep the microphone. */
  private var stopDeadline: Runnable? = null

  /** A session is running: something was asked of the engine and it has not finished yet. */
  val isListening: Boolean get() = recognizer != null

  /** Starts one session. `false` means nothing was started, so no callback will follow. */
  fun start(locale: String?): Boolean {
    if (recognizer != null) return false
    if (!SpeechRecognitionSupport.isAvailable(context)) {
      Log.w(LOG_TAG, "speech start refused reason=no-service")
      return false
    }
    val created =
      try {
        SpeechRecognizer.createSpeechRecognizer(context)
      } catch (error: RuntimeException) {
        // Some vendor builds claim a service and then throw while binding to it. JS hears why, so the
        // mic does not sit on its recording state waiting for a session that does not exist.
        Log.w(LOG_TAG, "speech start failed reason=create", error)
        handlers.error(SpeechRecognitionSupport.UNKNOWN, "create-failed")
        return false
      }
    created.setRecognitionListener(this)
    recognizer = created
    val language = SpeechRecognitionSupport.languageTag(locale, Locale.getDefault().toLanguageTag())
    Log.i(LOG_TAG, "speech start language=$language")
    try {
      created.startListening(intent(language))
    } catch (error: RuntimeException) {
      Log.w(LOG_TAG, "speech start failed reason=listen", error)
      handlers.error(SpeechRecognitionSupport.UNKNOWN, "start-failed")
      finish()
      return false
    }
    return true
  }

  /**
   * Stops the press but keeps the session: the engine still delivers what it had already heard as a
   * final result, and only then does the session end.
   */
  fun stop() {
    val current = recognizer ?: return
    Log.i(LOG_TAG, "speech stop")
    try {
      current.stopListening()
    } catch (error: RuntimeException) {
      Log.w(LOG_TAG, "speech stop failed", error)
      finish()
      return
    }
    // Some engines never answer a stop: a vendor build that was interrupted mid-utterance, or one
    // that decided the session was over without telling anyone. Without a deadline the session would
    // keep the microphone for the rest of the app's life and refuse every later start.
    armStopDeadline()
  }

  /** Drops whatever was said and ends the session now. */
  fun cancel() {
    val current = recognizer ?: return
    Log.i(LOG_TAG, "speech cancel")
    try {
      current.cancel()
    } catch (error: RuntimeException) {
      Log.w(LOG_TAG, "speech cancel failed", error)
    }
    finish()
  }

  /** Module teardown: no press survives it, so the microphone is handed back. */
  fun release() {
    if (recognizer == null) return
    cancel()
  }

  override fun onPartialResults(partialResults: Bundle?) {
    val text = firstResult(partialResults) ?: return
    handlers.partial(text)
  }

  override fun onResults(results: Bundle?) {
    // A session can end without a single word (a tap on the mic and an immediate stop); an empty
    // result is not a result, so JS hears nothing instead of a blank insertion.
    firstResult(results)?.let(handlers::result)
    finish()
  }

  override fun onError(error: Int) {
    Log.i(LOG_TAG, "speech error code=$error")
    handlers.error(SpeechRecognitionSupport.errorCode(error), "android-$error")
    finish()
  }

  override fun onReadyForSpeech(params: Bundle?) = Unit

  override fun onBeginningOfSpeech() = Unit

  override fun onRmsChanged(rmsdB: Float) = Unit

  override fun onBufferReceived(buffer: ByteArray?) = Unit

  override fun onEndOfSpeech() = Unit

  override fun onEvent(eventType: Int, params: Bundle?) = Unit

  /**
   * Ends the session once, whoever ends it: the engine's own result, an error, a cancel, a failed
   * start or the stop deadline. The recognizer is destroyed here, so a session leaves no listener and
   * no microphone behind.
   */
  private fun finish() {
    val current = recognizer ?: return
    recognizer = null
    clearStopDeadline()
    try {
      current.destroy()
    } catch (error: RuntimeException) {
      Log.w(LOG_TAG, "speech destroy failed", error)
    }
    Log.i(LOG_TAG, "speech end")
    handlers.end()
  }

  private fun armStopDeadline() {
    clearStopDeadline()
    val deadline = Runnable {
      stopDeadline = null
      Log.w(LOG_TAG, "speech stop timeout after ${STOP_TIMEOUT_MS}ms")
      finish()
    }
    stopDeadline = deadline
    mainHandler.postDelayed(deadline, STOP_TIMEOUT_MS)
  }

  private fun clearStopDeadline() {
    stopDeadline?.let(mainHandler::removeCallbacks)
    stopDeadline = null
  }

  private fun intent(language: String): Intent =
    Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
      putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
      // The requested language or the system's own: Chinese and English both work without asking.
      putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
      putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
      putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
      // The press decides when the utterance ends, not a pause in the middle of a sentence.
      putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, MIN_UTTERANCE_MS)
      putExtra(
        RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS,
        HOLD_SILENCE_MS,
      )
      putExtra(
        RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS,
        HOLD_SILENCE_MS,
      )
    }

  private fun firstResult(bundle: Bundle?): String? =
    bundle
      ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
      ?.firstOrNull()
      ?.trim()
      ?.takeIf { it.isNotEmpty() }

  private companion object {
    /** How long a pause may be before the engine decides the speaker has finished. */
    const val HOLD_SILENCE_MS = 5 * 60 * 1000L

    /** A press shorter than this is a slip, not a word. */
    const val MIN_UTTERANCE_MS = 500L

    /** How long the engine gets to answer a stop before the session is ended without it. */
    const val STOP_TIMEOUT_MS = 4_000L
  }
}
