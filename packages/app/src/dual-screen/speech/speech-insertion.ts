/**
 * THOR(speech) P2-16: where recognized words land in the box the user is typing in.
 *
 * The box may already hold text and the caret may sit inside it, so the words belong *at the caret*,
 * after what was already typed there and before the rest. Partial results replace each other (the
 * engine re-sends the whole utterance), so the insertion is expressed as the text around it: a
 * prefix and a suffix captured once, and the spoken words in between.
 */

export interface SpeechAnchor {
  /** Text before the caret when the press started. */
  prefix: string;
  /** Text after the caret when the press started. */
  suffix: string;
}

export interface SpeechInsertion {
  /** The box's whole text. */
  text: string;
  /** Where the caret goes: right after the spoken words. */
  caret: number;
}

/** Snapshot of the box at the moment the press started. A caret outside the text is clamped. */
export function createSpeechAnchor(text: string, caret: number): SpeechAnchor {
  const at = Math.min(Math.max(caret, 0), text.length);
  return { prefix: text.slice(0, at), suffix: text.slice(at) };
}

/** The box's text with `spoken` at the anchor, and the caret after it. */
export function composeSpeechText(anchor: SpeechAnchor, spoken: string): SpeechInsertion {
  return {
    text: `${anchor.prefix}${spoken}${anchor.suffix}`,
    caret: anchor.prefix.length + spoken.length,
  };
}

/**
 * The anchor a later result in the same session inserts at: after what was just spoken, before the
 * text that followed the caret. Rare, but an engine that reports twice must not overwrite itself.
 */
export function advanceSpeechAnchor(anchor: SpeechAnchor, spoken: string): SpeechAnchor {
  return { prefix: `${anchor.prefix}${spoken}`, suffix: anchor.suffix };
}

/** What one session has already put in the box: the anchor it used, and the words it wrote there. */
export interface SpeechInsertionState {
  anchor: SpeechAnchor;
  /** The text this session last wrote; `""` before the first partial result. */
  spoken: string;
}

/**
 * Where the next partial result goes, given what the box holds now.
 *
 * While the session is the only one writing, the answer is a range: the words it wrote last time,
 * which the engine's next partial replaces in place. Everything around that range stays, so text the
 * user typed while the session was listening survives the replacement.
 *
 * A box that no longer holds those words at that place has been edited inside them, and there is
 * nothing there that is safely the session's to replace. Then the words go in at the caret instead
 * and nothing is deleted.
 */
export function resolveSpeechAnchor(
  state: SpeechInsertionState,
  current: { text: string; caret: number },
): SpeechAnchor {
  if (state.spoken === "") return state.anchor;
  const start = state.anchor.prefix.length;
  const end = start + state.spoken.length;
  if (current.text.slice(start, end) !== state.spoken) {
    return createSpeechAnchor(current.text, current.caret);
  }
  return { prefix: current.text.slice(0, start), suffix: current.text.slice(end) };
}
