/**
 * THOR(right-stick): where one stick step leaves the read-only preview (card P2-14c, review).
 *
 * The preview scrolls by offset, so the offset it aims at has to be clamped at **both** ends. With
 * only the top clamp the offset ref walks past the end of a short file while the list stays put, and
 * the first part of the reverse push is spent walking that surplus back: a stretch of pushing where
 * nothing moves. The timeline clamps against `contentHeight - viewportHeight` for the same reason.
 */

/** What the preview last measured: its own scroll offset and how tall it is versus its content. */
export interface SourceScrollMetrics {
  offsetY: number;
  viewportHeight: number;
  contentHeight: number;
}

/**
 * The offset a step lands on, clamped to `[0, contentHeight - viewportHeight]`, or the current
 * offset when the list has not been measured yet (nothing to judge a step against).
 */
export function nextStickOffset(metrics: SourceScrollMetrics, deltaDp: number): number {
  if (!(metrics.viewportHeight > 0) || !(metrics.contentHeight > 0)) return metrics.offsetY;
  const maxOffsetY = Math.max(0, metrics.contentHeight - metrics.viewportHeight);
  const target = metrics.offsetY + deltaDp;
  return Math.min(maxOffsetY, Math.max(0, target));
}
