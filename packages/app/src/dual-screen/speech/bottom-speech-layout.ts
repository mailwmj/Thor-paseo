const listeners = new Set<() => void>();

let upperAreaHeight: number | null = null;

/**
 * Publishes the measured height of the lower screen's upper area (everything above the composer
 * dock slot) so the voice overlay stops cleanly above the input bar.
 */
export function setBottomUpperAreaHeight(height: number | null): void {
  const next = height !== null && Number.isFinite(height) && height > 0 ? Math.round(height) : null;
  if (next === upperAreaHeight) return;
  upperAreaHeight = next;
  listeners.forEach((listener) => listener());
}

export function getBottomUpperAreaHeight(): number | null {
  return upperAreaHeight;
}

export function subscribeBottomUpperAreaHeight(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
