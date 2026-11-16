import type { ThorKeyId } from "../keys/key-table";

const PAD_KEY_LABELS: Record<ThorKeyId, string> = {
  a: "A",
  b: "B",
  x: "X",
  y: "Y",
  "dpad-up": "Up",
  "dpad-down": "Down",
  "dpad-left": "Left",
  "dpad-right": "Right",
  l1: "L1",
  r1: "R1",
  l2: "L2",
  r2: "R2",
  l3: "L3",
  r3: "R3",
  select: "Select",
  start: "Start",
};

/** Display label for a physical gamepad key, or `"—"` when an action is unbound. */
export function formatPadKeyLabel(key: ThorKeyId | null): string {
  return key === null ? "—" : PAD_KEY_LABELS[key];
}
