import { speechErrorMessageKey } from "./speech-messages";
import type { SpeechOverlayState } from "./speech-session";

export const VOICE_PREVIEW_MAX_CHARS = 72;
const DEFAULT_FALLBACK_HEIGHT_FRACTION = 0.55;

export type VoiceOverlayContent =
  | {
      kind: "listening";
      transcript: string;
      hintKey: "message.speech.releaseToFinish" | "message.speech.releaseHoldToFinish";
      level: number;
    }
  | {
      kind: "processing";
      transcript: string;
      hintKey: "message.speech.recognizing";
      level: 0;
    }
  | {
      kind: "error";
      messageKey: string;
    };

/**
 * Keeps the newest tail of long live speech transcripts so overflowing multi-line text never hides
 * the words the user just spoke.
 */
export function tailSpeechPreview(
  text: string,
  maxChars: number = VOICE_PREVIEW_MAX_CHARS,
): string {
  const trimmed = text.trimStart();
  if (trimmed.length === 0) return "";
  const chars = Array.from(trimmed);
  if (chars.length <= maxChars) return trimmed;
  const keepCount = Math.max(1, maxChars - 1);
  const tail = chars
    .slice(chars.length - keepCount)
    .join("")
    .trimStart();
  return `…${tail}`;
}

/**
 * Covers the measured upper area above the input bar when present, or the top ~55% of the bottom
 * window as a safe fallback before layout or when the dock is hidden.
 */
export function resolveVoiceOverlayHeight(
  upperAreaHeight: number | null,
  windowHeight: number,
): number {
  if (upperAreaHeight !== null && Number.isFinite(upperAreaHeight) && upperAreaHeight > 0) {
    if (!Number.isFinite(windowHeight) || windowHeight <= 0 || upperAreaHeight < windowHeight) {
      return Math.round(upperAreaHeight);
    }
  }
  if (!Number.isFinite(windowHeight) || windowHeight <= 0) return 0;
  return Math.round(windowHeight * DEFAULT_FALLBACK_HEIGHT_FRACTION);
}

/** Maps active `SpeechOverlayState` into the minimal copy and meter inputs the overlay draws. */
export function resolveVoiceOverlayContent(state: SpeechOverlayState): VoiceOverlayContent | null {
  switch (state.phase) {
    case "idle":
      return null;
    case "listening":
      return {
        kind: "listening",
        transcript: tailSpeechPreview(state.text),
        hintKey:
          state.source === "y"
            ? "message.speech.releaseToFinish"
            : "message.speech.releaseHoldToFinish",
        level: state.level,
      };
    case "processing":
      return {
        kind: "processing",
        transcript: tailSpeechPreview(state.text),
        hintKey: "message.speech.recognizing",
        level: 0,
      };
    case "error":
      return {
        kind: "error",
        messageKey: speechErrorMessageKey(state.errorCode ?? "unknown"),
      };
  }
}
