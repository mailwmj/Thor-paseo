import { useSyncExternalStore } from "react";
import type { ActiveWorkspaceSelection } from "@/stores/last-workspace-selection";

export type VisibleWorkspaceSnapshot =
  | { selection: null; ready: false }
  | { selection: ActiveWorkspaceSelection; ready: boolean };

const NO_VISIBLE_WORKSPACE: VisibleWorkspaceSnapshot = { selection: null, ready: false };

export function createVisibleWorkspaceStore() {
  let snapshot = NO_VISIBLE_WORKSPACE;
  let owner: symbol | null = null;
  const listeners = new Set<() => void>();

  function notify() {
    for (const listener of listeners) listener();
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Only the focused upper workspace publishes. Remembered routes never enter this store. */
    publish(input: { selection: ActiveWorkspaceSelection; ready: boolean }) {
      const token = Symbol();
      owner = token;
      snapshot = input;
      notify();
      return () => {
        if (owner !== token) return;
        owner = null;
        snapshot = NO_VISIBLE_WORKSPACE;
        notify();
      };
    },
  };
}

export const visibleWorkspaceStore = createVisibleWorkspaceStore();

/** Lower-root consumers read the upper route's selection and readiness without Router context. */
export function useVisibleWorkspace(): VisibleWorkspaceSnapshot {
  return useSyncExternalStore(
    visibleWorkspaceStore.subscribe,
    visibleWorkspaceStore.getSnapshot,
    visibleWorkspaceStore.getSnapshot,
  );
}
