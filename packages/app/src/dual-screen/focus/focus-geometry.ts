/**
 * THOR(ux-v2): where the cross moves the focus cursor (card T-04).
 *
 * Pure geometry, so the movement rule can be asserted without a screen: any element counts as a
 * candidate when its centre lies on the pressed side of the current element's centre, and the
 * winner is the smallest `主方向距离 + 2 × 侧向偏移`. Doubling the sideways offset is what makes the
 * cursor stay in its column instead of jumping to a nearer row in the next column.
 *
 * No rectangles, no React: the store feeds it surface-relative rects.
 */
export type ThorFocusDirection = "up" | "down" | "left" | "right";

export interface ThorFocusRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ThorFocusCandidate<T> {
  key: T;
  rect: ThorFocusRect;
  /**
   * Wins against a sibling on the same row (card R1-03): the action bar's Ⓐ and Ⓑ sit the same
   * distance from the row above them, and ↓ has to reach Ⓐ.
   */
  preferred?: boolean;
}

function centerX(rect: ThorFocusRect): number {
  return rect.x + rect.width / 2;
}

function centerY(rect: ThorFocusRect): number {
  return rect.y + rect.height / 2;
}

/** Two elements share a line of the layout: their vertical bands overlap. */
function overlapsRow(from: ThorFocusRect, candidate: ThorFocusRect): boolean {
  return candidate.y < from.y + from.height && candidate.y + candidate.height > from.y;
}

/**
 * Distance along the pressed axis, or `null` when the candidate is not on that side. Touching
 * centres (zero distance) count as in the way, so a press never picks the element it is already on.
 */
function primaryDistance(
  from: ThorFocusRect,
  candidate: ThorFocusRect,
  direction: ThorFocusDirection,
): { primary: number; secondary: number } | null {
  const dx = centerX(candidate) - centerX(from);
  const dy = centerY(candidate) - centerY(from);
  switch (direction) {
    case "up":
      return dy < 0 ? { primary: -dy, secondary: Math.abs(dx) } : null;
    case "down":
      return dy > 0 ? { primary: dy, secondary: Math.abs(dx) } : null;
    case "left":
      return dx < 0 ? { primary: -dx, secondary: Math.abs(dy) } : null;
    case "right":
      return dx > 0 ? { primary: dx, secondary: Math.abs(dy) } : null;
  }
}

/**
 * The element the cursor moves to, or `null` when nothing lies that way.
 *
 * The cheapest candidate wins, and a tie keeps the candidate seen first, so the same layout always
 * moves the same way instead of depending on object order. A `preferred` candidate takes the press
 * over its siblings on the same row, as long as they are equally far along the pressed axis: since
 * the compact action bar hangs its buttons on the right, Ⓐ sits further out than Ⓑ even though a
 * press into their row is the same press for both (card R1-03). Across rows the cost decides as
 * before, so a preferred element further away never wins.
 *
 * ← → stay on their own line (card R2-06): a sideways press only considers elements whose vertical
 * band overlaps the current one, and with nothing on that line it moves nowhere. Without this an
 * action bar's ← → fell out of the bar into the row above it — Ⓐ is a disabled stop until the
 * question is answered, so Ⓑ's → had no row-mate left and took the nearest thing off the row.
 */
export function pickInDirection<T>(
  from: ThorFocusRect,
  candidates: readonly ThorFocusCandidate<T>[],
  direction: ThorFocusDirection,
): T | null {
  let bestKey: T | null = null;
  let bestCost = Number.POSITIVE_INFINITY;
  let bestPrimary = Number.POSITIVE_INFINITY;
  let bestPreferred = false;
  const horizontal = direction === "left" || direction === "right";
  const pool = horizontal
    ? candidates.filter((candidate) => overlapsRow(from, candidate.rect))
    : candidates;
  for (const candidate of pool) {
    const distance = primaryDistance(from, candidate.rect, direction);
    if (!distance) continue;
    const cost = distance.primary + 2 * distance.secondary;
    const preferred = candidate.preferred === true;
    if (distance.primary === bestPrimary) {
      // Same row: the preferred candidate takes the press, whatever its sideways offset; between
      // two candidates of the same standing the cheaper one wins and an equal cost keeps the first.
      if (preferred !== bestPreferred) {
        if (!preferred) continue;
      } else if (cost >= bestCost) {
        continue;
      }
    } else if (cost >= bestCost) {
      continue;
    }
    bestPrimary = distance.primary;
    bestCost = cost;
    bestKey = candidate.key;
    bestPreferred = preferred;
  }
  return bestKey;
}
