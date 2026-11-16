import type { ThorKeyId } from "./key-table";

let activeTalkKey: ThorKeyId | null = null;
let ownerToken: object | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

/**
 * THOR(pad-bindings): records the physical key locked by an active hold-to-talk gesture while in
 * the `talking` phase so the release prompt keeps showing the key the user must release even if
 * bindings are edited mid-recording.
 */
export function setActiveTalkKey(key: ThorKeyId | null, owner?: object): void {
  const nextOwner = key === null ? null : (owner ?? null);
  if (activeTalkKey === key && ownerToken === nextOwner) return;
  activeTalkKey = key;
  ownerToken = nextOwner;
  notify();
}

export function clearActiveTalkKey(owner?: object): void {
  if (owner !== undefined && ownerToken !== owner) return;
  if (activeTalkKey === null && ownerToken === null) return;
  activeTalkKey = null;
  ownerToken = null;
  notify();
}

export function getActiveTalkKey(): ThorKeyId | null {
  return activeTalkKey;
}

export function subscribeActiveTalkKey(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
