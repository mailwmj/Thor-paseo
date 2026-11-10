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
   * Wins a tie against the other candidates on the same cost (card R1-03): the card's Ⓐ action
   * sits beside its Ⓑ action, equally far from the option above them, and ↓ must reach Ⓐ.
   */
  preferred?: boolean;
}

function centerX(rect: ThorFocusRect): number {
  return rect.x + rect.width / 2;
}

function centerY(rect: ThorFocusRect): number {
  return rect.y + rect.height / 2;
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
 * A tie keeps the candidate seen first, so the same layout always moves the same way instead of
 * depending on object order — unless one of the tied candidates is `preferred`.
 */
export function pickInDirection<T>(
  from: ThorFocusRect,
  candidates: readonly ThorFocusCandidate<T>[],
  direction: ThorFocusDirection,
): T | null {
  let bestKey: T | null = null;
  let bestCost = Number.POSITIVE_INFINITY;
  let bestPreferred = false;
  for (const candidate of candidates) {
    const distance = primaryDistance(from, candidate.rect, direction);
    if (!distance) continue;
    const cost = distance.primary + 2 * distance.secondary;
    const preferred = candidate.preferred === true;
    if (cost > bestCost) continue;
    // Equal cost: the preferred candidate takes the press, and two preferred ones keep the first.
    if (cost === bestCost && (bestPreferred || !preferred)) continue;
    bestCost = cost;
    bestKey = candidate.key;
    bestPreferred = preferred;
  }
  return bestKey;
}
