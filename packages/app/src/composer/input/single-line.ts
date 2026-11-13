/**
 * THOR(ux-v2 R-01): whether the lower screen's dock rests as one line.
 *
 * A request card on the page forces the one-line shape whatever the input is doing. Otherwise the
 * dock keeps it only while the user has nothing in hand — the editor is not focused, there is no
 * text and no attachment. Touching the row or pressing X focuses the editor, and the first typed
 * character or attachment expands it; nothing is animated.
 */
export function resolveOneLineDock(input: {
  /** The caller forces the one-line shape (a request card owns the page). */
  forced: boolean;
  /** This surface asks the dock to rest as one line (only the lower screen does). */
  collapseWhenIdle: boolean;
  inputFocused: boolean;
  hasText: boolean;
  attachmentCount: number;
}): boolean {
  if (input.forced) return true;
  if (!input.collapseWhenIdle) return false;
  return !input.inputFocused && !input.hasText && input.attachmentCount === 0;
}
