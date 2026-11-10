/**
 * THOR(speech) P2-16: one push-to-talk session, shared by the two ways to start one.
 *
 * The lower screen's mic and a held X do the same thing, so there is one session and not two: press
 * again (or let go) and the words stop, whatever started them. The session knows nothing about the
 * composer — it writes into whatever *text sink* is registered with it, which is the composer's
 * editor or the terminal's line editor, whichever the dock currently shows.
 *
 * Native is the only source of truth about what was heard: partials arrive many times, the final
 * result once, and every session ends with `onSpeechEnd`.
 */
import {
  cancelSpeech,
  isSpeechSupported,
  startSpeech,
  stopSpeech,
  subscribeSpeech,
} from "../native";
import type { SpeechErrorCode } from "../native-contract";
import {
  advanceSpeechAnchor,
  composeSpeechText,
  createSpeechAnchor,
  type SpeechAnchor,
} from "./speech-insertion";

/** The box the words land in. Read at press time, so it is always the box on screen. */
export interface SpeechTextSink {
  /** The text the box holds now, and where its caret is. */
  read(): { text: string; caret: number };
  /** Replace the box's whole text and put the caret here. */
  write(text: string, caret: number): void;
}

/** One toast per failed session, on the screen whose input was about to receive the words. */
export type SpeechErrorReporter = (code: SpeechErrorCode) => void;

interface Registration {
  sink: SpeechTextSink;
  reportError: SpeechErrorReporter;
}

/** One running session: the box it belongs to, and where its words are being inserted. */
interface SpeechRun {
  sink: SpeechTextSink;
  /** Moves as results arrive; partial results always replace what came before the caret. */
  insertAt: SpeechAnchor;
  /** Where the text was when the press started, so a cancel can put it back. */
  origin: SpeechAnchor;
  reportError: SpeechErrorReporter;
}

const listeners = new Set<() => void>();

let registration: Registration | null = null;
let run: SpeechRun | null = null;
let listening = false;
let unsubscribeNative: (() => void) | null = null;

function notify(): void {
  listeners.forEach((listener) => listener());
}

function setListening(next: boolean): void {
  if (listening === next) return;
  listening = next;
  notify();
}

/** `useSyncExternalStore` subscriber: the mic's recording state follows this. */
export function subscribeSpeechListening(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function isSpeechListening(): boolean {
  return listening;
}

/**
 * Points the session at a box. Called by whichever input is mounted; the last one to register owns
 * the words, because only one input is on screen at a time.
 */
export function registerSpeechSink(
  sink: SpeechTextSink,
  reportError: SpeechErrorReporter,
): () => void {
  const registered: Registration = { sink, reportError };
  registration = registered;
  return () => {
    if (registration !== registered) return;
    registration = null;
    // The box is gone; a session that was still talking has nothing left to insert into.
    cancelSpeechSession();
  };
}

/**
 * Starts a session, or reports that it cannot: `false` means nothing will be heard, and the caller
 * falls back to what the press would have done without speech. An error code is reported as well
 * when there is a box to report it to.
 */
export function startSpeechSession(): boolean {
  if (listening) return true;
  const current = registration;
  if (!current) return false;
  if (!isSpeechSupported()) {
    current.reportError("no-service");
    return false;
  }
  const text = current.sink.read();
  const origin = createSpeechAnchor(text.text, text.caret);
  run = {
    sink: current.sink,
    insertAt: origin,
    origin,
    reportError: current.reportError,
  };
  setListening(true);
  subscribeNativeOnce();
  // A rejected start is a session that never happened; native reports its reason as an event, so
  // this only catches the bridge itself failing.
  void startSpeech().catch(() => {
    if (!run) return;
    run.reportError("unknown");
    run = null;
    setListening(false);
  });
  return true;
}

/** Ends the press. The session stays up until the engine's final result arrives. */
export function stopSpeechSession(): void {
  if (!listening) return;
  stopSpeech();
}

/** Drops the words and puts the box back the way it was. */
export function cancelSpeechSession(): void {
  const active = run;
  if (!active) {
    setListening(false);
    return;
  }
  cancelSpeech();
  active.sink.write(`${active.origin.prefix}${active.origin.suffix}`, active.origin.prefix.length);
  run = null;
  setListening(false);
}

function subscribeNativeOnce(): void {
  if (unsubscribeNative) return;
  unsubscribeNative = subscribeSpeech({
    onPartial({ text }) {
      const active = run;
      if (!active) return;
      const insertion = composeSpeechText(active.insertAt, text);
      active.sink.write(insertion.text, insertion.caret);
    },
    onResult({ text }) {
      const active = run;
      if (!active) return;
      const insertion = composeSpeechText(active.insertAt, text);
      active.sink.write(insertion.text, insertion.caret);
      // A second result in one session continues after what was just said instead of replacing it.
      active.insertAt = advanceSpeechAnchor(active.insertAt, text);
    },
    onError({ code }) {
      // The words already in the box stay where they are: the box never loses what it held before
      // the press, and it does not lose a half-heard sentence either.
      const active = run;
      run = null;
      setListening(false);
      active?.reportError(code);
    },
    onEnd() {
      run = null;
      setListening(false);
    },
  });
}
