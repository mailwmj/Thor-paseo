/**
 * THOR(right-stick): one frame of stick scrolling for the terminal's scrollback (card P2-14b).
 *
 * The stick produces dp, the scrollback moves in rows. What does not fill a row stays owed, so a
 * light push moves the screen after a few frames instead of being rounded away every frame, and a
 * push the other way spends what was owed before it moves the screen back.
 */
export interface TerminalStickScrollStep {
  /** Whole rows to scroll; positive scrolls towards newer lines. */
  rows: number;
  /** The fraction left over, carrying the sign of the last step. */
  owedRows: number;
}

export function resolveTerminalStickScroll(input: {
  deltaDp: number;
  rowHeight: number;
  owedRows: number;
}): TerminalStickScrollStep {
  const owedRows = Number.isFinite(input.owedRows) ? input.owedRows : 0;
  if (
    !Number.isFinite(input.deltaDp) ||
    !Number.isFinite(input.rowHeight) ||
    input.rowHeight <= 0
  ) {
    return { rows: 0, owedRows };
  }
  const total = owedRows + input.deltaDp / input.rowHeight;
  const rows = Math.trunc(total);
  return { rows, owedRows: total - rows };
}
