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
