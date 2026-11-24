/**
 * THOR(speech) P2-16: the lower screen's mic, wired to the Ling speech session (not the phone's
 * system recognizer).
 *
 * One hook per input that can receive the words. It registers the box with the Ling session while
 * it is mounted, reports a failed session once with the app's own toast, and hands the press back
 * to the caller when speech is not this surface's job — so an ordinary composer keeps its
 * dictation and a realtime voice call keeps its mute button.
 */
import { useCallback, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { useToastOptional } from "@/contexts/toast-api-context";
import { useBottomApprovalStore } from "../console/approval/bottom-approval-store";
import { speechErrorMessageKey } from "./speech-messages";
import {
  activateSpeechSink,
  getSpeechOverlayState,
  hasSpeechOverlay,
  isSpeechInputLocked,
  isSpeechListening,
  isSpeechRecording,
  registerSpeechSink,
  startSpeechSession,
  stopSpeechSession,
  subscribeSpeechListening,
} from "./speech-session";
import { runWithSpeechSource } from "./speech-source";

export interface SystemSpeech {
  /** The words belong to this surface: the mic starts the Ling speech session instead of dictation. */
  enabled: boolean;
  /** A session is running or finishing; the mic shows the app's recording state. */
  listening: boolean;
  processing: boolean;
  /** Starts or stops; `false` when this press belongs to the caller's own voice or dictation. */
  press(): boolean;
  start(): boolean;
  stop(): void;
  activate(): void;
}

export function useSpeechListening(): boolean {
  return useSyncExternalStore(subscribeSpeechListening, isSpeechListening, isSpeechListening);
}

export function useSystemSpeech({
  bottomSurface,
  readOnly,
  disabled,
  inputDisabled,
  read,
  write,
}: {
  /** This input is the lower screen's own box (`MessageInput`'s `isBottomSurface`). */
  bottomSurface?: boolean;
  /** A read-only box has nothing to insert into, so it talks to nothing. */
  readOnly: boolean;
  /** Something else already owns the microphone — a realtime voice call — so this press is not ours. */
  disabled?: boolean;
  inputDisabled?: boolean;
  read: () => { text: string; caret: number };
  write: (text: string, caret: number) => void;
}): SystemSpeech {
  const { t } = useTranslation();
  // A lower-screen input can be rendered without the app's toast host (a single panel, a test), and
  // a missing toast must not cost the user their typing — the press still works there.
  const toast = useToastOptional();
  const enabled = bottomSurface === true && !readOnly && !disabled && !inputDisabled;
  const active = useSpeechListening();
  const listening = useSyncExternalStore(
    subscribeSpeechListening,
    isSpeechRecording,
    isSpeechRecording,
  );
  const processing = active && !listening;
  // The editor's own state changes on every keystroke, so it is read through refs instead of being
  // a dependency of the registration effect. The same holds for the translator: a language switch
  // re-renders the composer but must not unregister the box mid-sentence.
  const readRef = useRef(read);
  readRef.current = read;
  const writeRef = useRef(write);
  writeRef.current = write;
  const reportRef = useRef<(code: Parameters<typeof speechErrorMessageKey>[0]) => void>(() => {});
  reportRef.current = (code) => {
    // BottomVoiceOverlay displays lower-screen session errors inline, so skip the duplicate toast.
    if (hasSpeechOverlay() && getSpeechOverlayState().phase === "error") return;
    toast?.error(t(speechErrorMessageKey(code)));
  };

  const sink = useMemo(
    () => ({
      read: () => readRef.current(),
      write: (text: string, caret: number) => writeRef.current(text, caret),
    }),
    [],
  );
  useLayoutEffect(() => {
    if (!enabled) return;
    return registerSpeechSink(sink, (code) => reportRef.current(code));
  }, [enabled, sink]);

  const activate = useCallback(() => {
    if (enabled) activateSpeechSink(sink);
  }, [enabled, sink]);

  const start = useCallback(() => {
    const approvalVisible = useBottomApprovalStore.getState().current !== null;
    if (bottomSurface && (readOnly || inputDisabled || (isSpeechInputLocked() && !approvalVisible)))
      return true;
    if (!enabled) return false;
    if (isSpeechListening()) return true;
    if (
      !runWithSpeechSource("mic", () =>
        startSpeechSession({ allowCurrentApproval: approvalVisible }),
      )
    ) {
      if (!approvalVisible) reportRef.current("unknown");
    }
    return true;
  }, [bottomSurface, enabled, inputDisabled, readOnly]);
  const stop = useCallback(() => stopSpeechSession(), []);

  const press = useCallback(() => {
    if (isSpeechListening()) {
      stopSpeechSession();
      return true;
    }
    return start();
  }, [start]);

  return { enabled, listening, processing, press, start, stop, activate };
}

/**
 * The mic's recording state, whichever pipeline is listening: the app draws one disc for dictation
 * and for the Ling speech session, so this is the flag the button reads.
 */
export function resolveMicRecording(
  dictating: boolean,
  speech: Pick<SystemSpeech, "listening">,
): boolean {
  return dictating || speech.listening;
}
