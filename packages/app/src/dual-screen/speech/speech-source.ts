/**
 * Tracks how a push-to-talk session started (`"y"` gamepad hold vs `"mic"` button tap) across the
 * trigger call boundary so callers keep passing the existing `startSpeechSession` options shape.
 */
export type SpeechSessionSource = "y" | "mic";

let pendingSource: SpeechSessionSource | null = null;

export function runWithSpeechSource<T>(source: SpeechSessionSource, fn: () => T): T {
  const previous = pendingSource;
  pendingSource = source;
  try {
    return fn();
  } finally {
    pendingSource = previous;
  }
}

export function consumePendingSpeechSource(): SpeechSessionSource | null {
  const current = pendingSource;
  pendingSource = null;
  return current;
}
