/**
 * THOR(speech) P2-16: the lower screen's mic, wired to the phone's recognizer.
 *
 * One hook per input that can receive the words. It registers the box with the session while it is
 * mounted, reports a failed session once with the app's own toast, and hands the press back to the
 * caller when speech is not this surface's job — so an ordinary composer keeps its dictation.
 */
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { useToastOptional } from "@/contexts/toast-api-context";
import { speechErrorMessageKey } from "./speech-messages";
import {
  isSpeechListening,
  registerSpeechSink,
  startSpeechSession,
  stopSpeechSession,
  subscribeSpeechListening,
} from "./speech-session";

export interface SystemSpeech {
  /** The words belong to this surface: the mic starts the recognizer instead of dictation. */
  enabled: boolean;
  /** A session is running or finishing; the mic shows the app's recording state. */
  listening: boolean;
  /** Starts or stops; `false` when this press belongs to the caller's own dictation. */
  press(): boolean;
}

export function useSystemSpeech({
  bottomSurface,
  readOnly,
  read,
  write,
}: {
  /** This input is the lower screen's own box (`MessageInput`'s `isBottomSurface`). */
  bottomSurface?: boolean;
  /** A read-only box has nothing to insert into, so it talks to nothing. */
  readOnly: boolean;
  read: () => { text: string; caret: number };
  write: (text: string, caret: number) => void;
}): SystemSpeech {
  // A lower-screen input can be rendered without the app's toast host (a single panel, a test), and
  // a missing toast must not cost the user their typing — the press still works there.
  const toast = useToastOptional();
  const { t } = useTranslation();
  const enabled = bottomSurface === true && !readOnly;
  const listening = useSyncExternalStore(
    subscribeSpeechListening,
    isSpeechListening,
    isSpeechListening,
  );
  // The editor's own state changes on every keystroke, so it is read through refs instead of being
  // a dependency of the registration effect.
  const readRef = useRef(read);
  readRef.current = read;
  const writeRef = useRef(write);
  writeRef.current = write;

  useEffect(() => {
    if (!enabled) return;
    return registerSpeechSink(
      {
        read: () => readRef.current(),
        write: (text, caret) => writeRef.current(text, caret),
      },
      (code) => toast?.error(t(speechErrorMessageKey(code))),
    );
  }, [enabled, t, toast]);

  const press = useCallback(() => {
    if (!enabled) return false;
    if (isSpeechListening()) stopSpeechSession();
    else startSpeechSession();
    return true;
  }, [enabled]);

  return { enabled, listening, press };
}

/**
 * The mic's recording state, whichever pipeline is listening: the app draws one disc for dictation
 * and for the phone's recognizer, so this is the flag the button reads.
 */
export function resolveMicRecording(dictating: boolean, speech: SystemSpeech): boolean {
  return dictating || speech.listening;
}
