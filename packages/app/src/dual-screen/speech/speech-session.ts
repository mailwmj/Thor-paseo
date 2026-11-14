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
import { thorFocus } from "../focus/focus-store";
import { Keyboard, Platform } from "react-native";
import * as Haptics from "expo-haptics";
import { useBottomApprovalStore } from "../console/approval/bottom-approval-store";
import {
  advanceSpeechAnchor,
  composeSpeechText,
  createSpeechAnchor,
  resolveSpeechAnchor,
  type SpeechInsertionState,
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
  pending: boolean;
  /** Where the words go, and what this session has already written there. */
  insertion: SpeechInsertionState;
  reportError: SpeechErrorReporter;
}

const listeners = new Set<() => void>();

let registration: Registration | null = null;
const registrations = new Set<Registration>();
let run: SpeechRun | null = null;
let listening = false;
/** The press is over but the engine has not sent its final result yet. */
let stopping = false;
let unsubscribeNative: (() => void) | null = null;
let unsubscribeLocks: (() => void) | null = null;

export function isSpeechInputLocked(): boolean {
  return thorFocus.hasTrap() || useBottomApprovalStore.getState().current !== null;
}

function notify(): void {
  listeners.forEach((listener) => listener());
}

function setListening(next: boolean): void {
  if (listening === next) return;
  listening = next;
  notify();
}

/** Ends the bookkeeping of one session, leaving whatever it wrote in the box alone. */
function dropRun(): void {
  unsubscribeLocks?.();
  unsubscribeLocks = null;
  run = null;
  stopping = false;
  setListening(false);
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

/** False as soon as the hand is released, even while the final request finishes. */
export function isSpeechRecording(): boolean {
  return listening && !stopping;
}

/**
 * Points the session at a box. Called by whichever input is mounted; the last one to register owns
 * the words, because only one input is on screen at a time.
 */
export function registerSpeechSink(
  sink: SpeechTextSink,
  reportError: SpeechErrorReporter,
): () => void {
  if (run) cancelSpeechSession();
  const registered: Registration = { sink, reportError };
  registrations.add(registered);
  registration = registered;
  return () => {
    registrations.delete(registered);
    if (registration !== registered) return;
    registration = [...registrations].at(-1) ?? null;
    // The box is gone; a session that was still talking has nothing left to insert into. Its words
    // stay in the box it wrote them into: an insertion is not undone by the box being unregistered.
    cancelSpeechSession();
  };
}

/** A focused editor becomes the target without discarding other mounted editors. */
export function activateSpeechSink(sink: SpeechTextSink): void {
  const next = [...registrations].find((entry) => entry.sink === sink);
  if (!next || next === registration) return;
  if (run) cancelSpeechSession();
  registration = next;
}

/**
 * Starts a session, or reports that it cannot: `false` means nothing will be heard, and the caller
 * falls back to what the press would have done without speech.
 *
 * A build whose native module predates the recognizer answers `false` without a message: that is not
 * a failure the user can act on, it is a build without the feature, and the mic keeps working the
 * way it always did.
 */
export function startSpeechSession(options?: { allowCurrentApproval?: boolean }): boolean {
  const approval = options?.allowCurrentApproval ? useBottomApprovalStore.getState().current : null;
  const isLocked = () => {
    if (!approval) return isSpeechInputLocked();
    return (
      useBottomApprovalStore.getState().current?.item.key !== approval.item.key ||
      thorFocus.trapCount() > 1
    );
  };
  if (isLocked()) return false;
  if (listening) {
    // Pressing again while the last sentence is still being finished would start a second session on
    // top of a result that is about to arrive. Say no, so the caller falls back instead of talking
    // into a session that is not there.
    return !stopping;
  }
  const current = registration;
  if (!current) return false;
  if (!isSpeechSupported()) return false;
  const text = current.sink.read();
  const origin = createSpeechAnchor(text.text, text.caret);
  const started: SpeechRun = {
    sink: current.sink,
    pending: true,
    insertion: { anchor: origin, spoken: "" },
    reportError: current.reportError,
  };
  run = started;
  const cancelIfLocked = () => {
    if (isLocked()) cancelSpeechSession();
  };
  const unsubscribeTrap = thorFocus.subscribeTrap(cancelIfLocked);
  const unsubscribeApproval = useBottomApprovalStore.subscribe(cancelIfLocked);
  unsubscribeLocks = () => {
    unsubscribeTrap();
    unsubscribeApproval();
  };
  stopping = false;
  setListening(true);
  if (Platform.OS === "android") Keyboard.dismiss();
  subscribeNativeOnce();
  const failed = () => {
    // Native answered "nothing started" without an error event. Without this the mic would stay on
    // its recording state for a session that does not exist, and every later press would be refused.
    if (run !== started) return;
    dropRun();
    started.reportError("unknown");
  };
  void (async () => {
    try {
      // A rejected start is a session that never happened; native reports its own reason as an
      // event, so this only catches the bridge failing or answering "nothing started".
      const didStart = await startSpeech({ scope: "bottom" });
      started.pending = false;
      if (!didStart) failed();
      else if (run === started && stopping) stopSpeech();
      else if (run === started && Platform.OS === "android") {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
    } catch {
      failed();
    }
  })();
  return true;
}

/** Ends the press. The session stays up until the engine's final result arrives. */
export function stopSpeechSession(): void {
  if (!listening || stopping) return;
  stopping = true;
  notify();
  if (!run?.pending) stopSpeech();
}

/**
 * Drops the words and ends the session now. Whatever the session already wrote stays where it is: it
 * is what the user said, and a session ending is not a reason to take it back — not when the engine
 * is cancelled, and not when the box is unregistered because the composer went away.
 */
export function cancelSpeechSession(): void {
  if (!run) return;
  cancelSpeech();
  dropRun();
}

/** Writes what the engine has for this point of the session. */
function write(spoken: string): void {
  const active = run;
  if (!active) return;
  const anchor = resolveSpeechAnchor(active.insertion, active.sink.read());
  const insertion = composeSpeechText(anchor, spoken);
  active.sink.write(insertion.text, insertion.caret);
  active.insertion = { anchor, spoken };
}

function subscribeNativeOnce(): void {
  if (unsubscribeNative) return;
  unsubscribeNative = subscribeSpeech({
    onPartial({ text }) {
      write(text);
    },
    onResult({ text }) {
      const active = run;
      write(text);
      if (!active) return;
      // A second result in one session continues after what was just said instead of replacing it.
      active.insertion = {
        anchor: advanceSpeechAnchor(active.insertion.anchor, text),
        spoken: "",
      };
    },
    onError({ code }) {
      // The words already in the box stay where they are: the box never loses what it held before
      // the press, and it does not lose a half-heard sentence either.
      const active = run;
      dropRun();
      // Being interrupted (the app left the foreground, another app took the microphone) is not a
      // failure the user has to read about; the session simply ends.
      if (code !== "interrupted") active?.reportError(code);
    },
    onEnd() {
      dropRun();
    },
  });
}
