/**
 * THOR(speech) P2-16: what each failed session says.
 *
 * The codes are native's; the sentences are the app's. Codes with no sentence of their own fall back
 * to "recognition is unavailable", which is what the user has to act on anyway.
 */
import type { SpeechErrorCode } from "../native-contract";

const KEY_BY_CODE: Partial<Record<SpeechErrorCode, string>> = {
  "missing-key": "message.speech.missingLingKey",
  "no-service": "message.speech.unavailable",
  "permission-denied": "message.speech.permissionDenied",
  "no-speech": "message.speech.noSpeech",
  network: "message.speech.network",
  audio: "message.speech.unavailable",
  busy: "message.speech.unavailable",
  unknown: "message.speech.unavailable",
};

export function speechErrorMessageKey(code: SpeechErrorCode): string {
  return KEY_BY_CODE[code] ?? "message.speech.unavailable";
}
