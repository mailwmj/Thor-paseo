import { create } from "zustand";

const LOG_LIMIT = 80;

export interface OverlayLabLogEntry {
  id: number;
  at: string;
  source: string;
  message: string;
}

interface OverlayLabState {
  entries: OverlayLabLogEntry[];
  sequence: number;
  log: (source: string, message: string) => void;
  clear: () => void;
}

function timestamp(): string {
  return new Date().toTimeString().slice(0, 8);
}

/**
 * The lab log is module state rather than component state: probes fire from worklets and from
 * promise callbacks, and every line has to stay readable after the case that produced it unmounts.
 */
export const useOverlayLabStore = create<OverlayLabState>((set) => ({
  entries: [],
  sequence: 0,
  log: (source, message) =>
    set((state) => ({
      entries: [{ id: state.sequence, at: timestamp(), source, message }, ...state.entries].slice(
        0,
        LOG_LIMIT,
      ),
      sequence: state.sequence + 1,
    })),
  clear: () => set({ entries: [] }),
}));

export function labLog(source: string, message: string): void {
  useOverlayLabStore.getState().log(source, message);
}

export function describeError(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  return String(error);
}

export function describeRect(rect: {
  x: number;
  y: number;
  width: number;
  height: number;
}): string {
  return `x=${Math.round(rect.x)} y=${Math.round(rect.y)} ${Math.round(rect.width)}x${Math.round(rect.height)}`;
}
