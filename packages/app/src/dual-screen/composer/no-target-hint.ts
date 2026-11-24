const listeners = new Set<() => void>();

/**
 * Subscribes the visible "no target" dock (`EmptyDock`) to `focus-input` presses.
 *
 * Kept separate from `bottomSurfaceFocus.focus()` so unhydrated agents, archived agents, pending
 * routes, and dock-hiding subpages never misinterpret an absent editor registration as "no target".
 */
export function subscribeBottomNoTargetHint(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function countBottomNoTargetHintSubscribers(): number {
  return listeners.size;
}

export function notifyBottomNoTargetHint(): void {
  for (const listener of listeners) listener();
}
