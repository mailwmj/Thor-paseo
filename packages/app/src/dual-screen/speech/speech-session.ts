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
import { dualLog } from "../dual-log";
import { thorFocus } from "../focus/focus-store";
import { Keyboard, Platform } from "react-native";
import * as Haptics from "expo-haptics";
import { useBottomApprovalStore } from "../console/approval/bottom-approval-store";
import {
  createAdaptiveLevelState,
  resolveSpeechInputDb,
  stepAdaptiveLevel,
  type AdaptiveLevelState,
} from "./adaptive-level";
import {
  advanceSpeechAnchor,
  composeSpeechText,
  createSpeechAnchor,
  resolveSpeechAnchor,
  type SpeechInsertionState,
} from "./speech-insertion";
import { consumePendingSpeechSource, type SpeechSessionSource } from "./speech-source";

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

/** Card reveals ~150 ms after press-down so short taps (< 150 ms) never flash UI. */
export const SPEECH_CARD_REVEAL_DELAY_MS = 150;

/** Lifecycle phases rendered by the lower-screen voice overlay. */
export type SpeechSessionPhase = "idle" | "provisional" | "listening" | "processing" | "error";

/** Read-only snapshot of the active lower-screen speech session for the voice overlay. */
export interface SpeechOverlayState {
  readonly phase: SpeechSessionPhase;
  readonly cardVisible: boolean;
  /** Words written by this session so far (finalized segments plus active partial). */
  readonly text: string;
  /** Adaptive microphone loudness in `[0, 1]` for display only; `0` outside active recording. */
  readonly level: number;
  readonly source: SpeechSessionSource | null;
  readonly errorCode: SpeechErrorCode | null;
}

export interface SpeechStartSessionOptions {
  allowCurrentApproval?: boolean;
  source?: SpeechSessionSource;
  provisional?: boolean;
}

const IDLE_OVERLAY_STATE: SpeechOverlayState = {
  phase: "idle",
  cardVisible: false,
  text: "",
  level: 0,
  source: null,
  errorCode: null,
};

/** One running session: the box it belongs to, and where its words are being inserted. */
interface SpeechRun {
  sink: SpeechTextSink;
  provisional: boolean;
  cardVisible: boolean;
  pending: boolean;
  confirmed: boolean;
  pendingError: SpeechErrorCode | null;
  source: SpeechSessionSource;
  committed: string;
  /** Where the words go, and what this session has already written there. */
  insertion: SpeechInsertionState;
  reportError: SpeechErrorReporter;
  adaptive: AdaptiveLevelState;
  lastLevelAtMs: number | null;
  startedAtMs: number;
  revealTimer: ReturnType<typeof setTimeout> | null;
}

const listeners = new Set<() => void>();
const overlayListeners = new Set<() => void>();

let registration: Registration | null = null;
const registrations = new Set<Registration>();
let run: SpeechRun | null = null;
let listening = false;
/** The press is over but the engine has not sent its final result yet. */
let stopping = false;
let overlayState: SpeechOverlayState = IDLE_OVERLAY_STATE;
let mountedOverlays = 0;
let unsubscribeNative: (() => void) | null = null;
let unsubscribeLocks: (() => void) | null = null;

export function isSpeechInputLocked(): boolean {
  return thorFocus.hasTrap() || useBottomApprovalStore.getState().current !== null;
}

function notify(): void {
  listeners.forEach((listener) => listener());
}

function setOverlayState(next: SpeechOverlayState): void {
  if (
    overlayState.phase === next.phase &&
    overlayState.cardVisible === next.cardVisible &&
    overlayState.text === next.text &&
    overlayState.level === next.level &&
    overlayState.source === next.source &&
    overlayState.errorCode === next.errorCode
  ) {
    return;
  }
  overlayState = next;
  overlayListeners.forEach((listener) => listener());
}

function monotonicNowMs(): number {
  if (typeof globalThis.performance?.now === "function") {
    return globalThis.performance.now();
  }
  return Date.now();
}

function activePhase(target: SpeechRun): SpeechSessionPhase {
  return target.provisional ? "provisional" : "listening";
}

function logSpeechTiming(event: string, source: SpeechSessionSource, elapsedMs: number): void {
  dualLog(
    `speech timing event=${event} source=${source} t=${Math.max(0, Math.round(elapsedMs))}ms`,
  );
}

/** Clamps a raw native speech level onto `[0, 1]`, treating non-finite inputs as silence. */
export function normalizeSpeechLevel(level: number): number {
  if (!Number.isFinite(level)) return 0;
  if (level <= 0) return 0;
  if (level >= 1) return 1;
  return level;
}

function sessionText(active: SpeechRun): string {
  return `${active.committed}${active.insertion.spoken}`;
}

function triggerSpeechHaptic(style: Haptics.ImpactFeedbackStyle): void {
  if (Platform.OS !== "android") return;
  void Haptics.impactAsync(style).catch(() => {});
}

function setListening(next: boolean): void {
  if (listening === next) return;
  listening = next;
  notify();
}

/** Ends the bookkeeping of one session, leaving whatever it wrote in the box alone. */
function dropRun(): void {
  if (run?.revealTimer) {
    clearTimeout(run.revealTimer);
    run.revealTimer = null;
  }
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

/** `useSyncExternalStore` subscriber for the lower-screen voice overlay state (including live level). */
export function subscribeSpeechOverlay(listener: () => void): () => void {
  overlayListeners.add(listener);
  return () => {
    overlayListeners.delete(listener);
  };
}

export function getSpeechOverlayState(): SpeechOverlayState {
  return overlayState;
}

/** Clears a displayed error once the overlay's fade-out completes. */
export function clearSpeechOverlayError(): void {
  if (overlayState.phase === "error") {
    setOverlayState(IDLE_OVERLAY_STATE);
  }
}

/** Tracks mounted lower-screen voice overlays so error reporting avoids duplicate toasts. */
export function registerSpeechOverlay(): () => void {
  mountedOverlays += 1;
  let active = true;
  return () => {
    if (!active) return;
    active = false;
    mountedOverlays = Math.max(0, mountedOverlays - 1);
  };
}

export function hasSpeechOverlay(): boolean {
  return mountedOverlays > 0;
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
export function startSpeechSession(options?: SpeechStartSessionOptions): boolean {
  const source = options?.source ?? consumePendingSpeechSource() ?? "mic";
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
  if (overlayState.phase === "error") setOverlayState(IDLE_OVERLAY_STATE);
  const provisional = options?.provisional === true;
  const text = current.sink.read();
  const origin = createSpeechAnchor(text.text, text.caret);
  const startedAtMs = monotonicNowMs();
  const started: SpeechRun = {
    sink: current.sink,
    provisional,
    cardVisible: false,
    pending: true,
    confirmed: false,
    pendingError: null,
    source,
    committed: "",
    insertion: { anchor: origin, spoken: "" },
    reportError: current.reportError,
    adaptive: createAdaptiveLevelState(),
    lastLevelAtMs: null,
    startedAtMs,
    revealTimer: null,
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
  if (Platform.OS === "android" && !provisional) Keyboard.dismiss();
  subscribeNativeOnce();
  logSpeechTiming("js-start", source, 0);
  started.revealTimer = setTimeout(() => {
    started.revealTimer = null;
    if (run !== started) return;
    started.cardVisible = true;
    logSpeechTiming("card-visible", started.source, monotonicNowMs() - started.startedAtMs);
    if (started.pendingError && !started.provisional) return;
    setOverlayState({
      phase: stopping ? "processing" : activePhase(started),
      cardVisible: true,
      text: sessionText(started),
      level: stopping ? 0 : overlayState.level,
      source: started.source,
      errorCode: null,
    });
  }, SPEECH_CARD_REVEAL_DELAY_MS);
  setOverlayState({
    phase: activePhase(started),
    cardVisible: false,
    text: "",
    level: 0,
    source,
    errorCode: null,
  });
  const handleFailure = (code: SpeechErrorCode) => {
    if (run !== started) return;
    started.pending = false;
    if (started.provisional) {
      // Hold failures silently until 350 ms so a short tap still cancels without error UI.
      started.pendingError ??= code;
      return;
    }
    dropRun();
    setOverlayState({
      phase: "error",
      cardVisible: true,
      text: sessionText(started),
      level: 0,
      source: started.source,
      errorCode: code,
    });
    started.reportError(code);
  };
  void (async () => {
    try {
      // A rejected start is a session that never happened; native reports its own reason as an
      // event, so this only catches the bridge failing or answering "nothing started".
      const didStart = await startSpeech({ scope: "bottom", source });
      started.pending = false;
      if (!didStart) handleFailure("unknown");
      else if (run === started && stopping) {
        setOverlayState({
          phase: "processing",
          cardVisible: started.cardVisible,
          text: sessionText(started),
          level: 0,
          source: started.source,
          errorCode: null,
        });
        stopSpeech();
      } else if (run === started) {
        started.confirmed = true;
        setOverlayState({
          phase: activePhase(started),
          cardVisible: started.cardVisible,
          text: sessionText(started),
          level:
            overlayState.phase === "listening" || overlayState.phase === "provisional"
              ? overlayState.level
              : 0,
          source: started.source,
          errorCode: null,
        });
        if (!started.provisional) {
          triggerSpeechHaptic(Haptics.ImpactFeedbackStyle.Heavy);
        }
      }
    } catch {
      handleFailure("unknown");
    }
  })();
  return true;
}

/** Promotes a provisional press-down capture into a confirmed hold session. */
export function confirmSpeechSession(): void {
  const active = run;
  if (!active || !active.provisional) return;
  active.provisional = false;
  if (active.pendingError) {
    const code = active.pendingError;
    dropRun();
    setOverlayState({
      phase: "error",
      cardVisible: true,
      text: sessionText(active),
      level: 0,
      source: active.source,
      errorCode: code,
    });
    active.reportError(code);
    return;
  }
  if (Platform.OS === "android") Keyboard.dismiss();
  setOverlayState({
    phase: stopping ? "processing" : "listening",
    cardVisible: active.cardVisible,
    text: sessionText(active),
    level: stopping ? 0 : overlayState.level,
    source: active.source,
    errorCode: null,
  });
  if (active.confirmed && !stopping) {
    triggerSpeechHaptic(Haptics.ImpactFeedbackStyle.Heavy);
  }
}

/** Ends the press. The session stays up until the engine's final result arrives. */
export function stopSpeechSession(): void {
  if (!listening || stopping) return;
  const active = run;
  stopping = true;
  notify();
  if (active?.confirmed) {
    setOverlayState({
      phase: "processing",
      cardVisible: active.cardVisible,
      text: sessionText(active),
      level: 0,
      source: active.source,
      errorCode: null,
    });
    triggerSpeechHaptic(Haptics.ImpactFeedbackStyle.Light);
  }
  if (!active?.pending) stopSpeech();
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
  setOverlayState(IDLE_OVERLAY_STATE);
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

function syncTranscriptOverlay(active: SpeechRun): void {
  if (!stopping) active.confirmed = true;
  const phase = stopping ? "processing" : activePhase(active);
  setOverlayState({
    phase,
    cardVisible: active.cardVisible,
    text: sessionText(active),
    level: stopping ? 0 : overlayState.level,
    source: active.source,
    errorCode: null,
  });
}

function subscribeNativeOnce(): void {
  if (unsubscribeNative) return;
  unsubscribeNative = subscribeSpeech({
    onLevel({ level, db }) {
      const active = run;
      if (!active || stopping) return;
      active.confirmed = true;
      const now = monotonicNowMs();
      const dtMs = active.lastLevelAtMs === null ? 66 : Math.max(0, now - active.lastLevelAtMs);
      active.lastLevelAtMs = now;
      const stepped = stepAdaptiveLevel(active.adaptive, resolveSpeechInputDb({ level, db }), dtMs);
      active.adaptive = stepped.state;
      if (active.pendingError) return;
      setOverlayState({
        phase: activePhase(active),
        cardVisible: active.cardVisible,
        text: sessionText(active),
        level: stepped.level,
        source: active.source,
        errorCode: null,
      });
    },
    onPartial({ text }) {
      const active = run;
      write(text);
      if (active) syncTranscriptOverlay(active);
    },
    onResult({ text }) {
      const active = run;
      write(text);
      if (!active) return;
      // A second result in one session continues after what was just said instead of replacing it.
      active.committed = `${active.committed}${text}`;
      active.insertion = {
        anchor: advanceSpeechAnchor(active.insertion.anchor, text),
        spoken: "",
      };
      syncTranscriptOverlay(active);
    },
    onError({ code }) {
      // The words already in the box stay where they are: the box never loses what it held before
      // the press, and it does not lose a half-heard sentence either.
      const active = run;
      if (!active) return;
      // Being interrupted (the app left the foreground, another app took the microphone) is not a
      // failure the user has to read about; the session simply ends.
      if (code === "interrupted") {
        dropRun();
        setOverlayState(IDLE_OVERLAY_STATE);
        return;
      }
      if (active.provisional) {
        active.pending = false;
        active.pendingError ??= code;
        return;
      }
      dropRun();
      setOverlayState({
        phase: "error",
        cardVisible: true,
        text: sessionText(active),
        level: 0,
        source: active.source,
        errorCode: code,
      });
      active.reportError(code);
    },
    onEnd() {
      const active = run;
      if (!active) return;
      if (active.provisional && active.pendingError) {
        // Keep the buffered provisional error until either 350 ms confirms it or short release drops it.
        return;
      }
      dropRun();
      setOverlayState(IDLE_OVERLAY_STATE);
    },
  });
}
