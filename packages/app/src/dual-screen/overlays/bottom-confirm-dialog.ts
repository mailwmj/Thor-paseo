import type { ConfirmDialogInput } from "@/utils/confirm-dialog";

/**
 * Confirmation requests raised from the lower surface.
 *
 * `utils/confirm-dialog.ts` is the upper-surface contract: on Android it uses `Alert.alert`, which
 * opens on the activity's display (the top screen) — see `thor-results/P2-01/MATRIX.md`, O4. This
 * module is the same contract for a caller on the lower screen: same input, `Promise<boolean>`,
 * serialized like the native alert queue, and settled `false` if the host goes away.
 *
 * Call sites choose by where the code runs, not by a global switch: lower-screen code calls
 * `confirmBottomDialog`, everything else keeps `confirmDialog`.
 */
/**
 * THOR(ux-v2) card S-07: a lower-screen confirmation may describe itself as lines instead of one
 * `message` string, so the sheet can lay the first line out as the subject and the rest as detail.
 *
 * Everything in `ConfirmDialogInput` still says what the dialog means (title, labels, destructive);
 * `bodyLines` only says how the lower surface should draw its own sheet. A request without it draws
 * exactly what it drew before.
 */
export interface BottomConfirmDialogInput extends ConfirmDialogInput {
  bodyLines?: readonly string[];
}

export interface BottomConfirmRequest {
  id: number;
  input: BottomConfirmDialogInput;
  resolve: (confirmed: boolean) => void;
}

export interface BottomConfirmSnapshot {
  active: BottomConfirmRequest | null;
  queued: readonly BottomConfirmRequest[];
}

let nextRequestId = 1;
let active: BottomConfirmRequest | null = null;
let queued: BottomConfirmRequest[] = [];
const listeners = new Set<() => void>();
let snapshot: BottomConfirmSnapshot = { active: null, queued: [] };

function publish(): void {
  snapshot = { active, queued: [...queued] };
  for (const listener of listeners) listener();
}

export function subscribeBottomConfirm(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getBottomConfirmSnapshot(): BottomConfirmSnapshot {
  return snapshot;
}

/** Asks on the lower surface. Settles once, `true` for confirm and `false` otherwise. */
export function confirmBottomDialog(input: BottomConfirmDialogInput): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const request: BottomConfirmRequest = { id: nextRequestId++, input, resolve };
    if (active) queued = [...queued, request];
    else active = request;
    publish();
  });
}

/**
 * Closes the active request. A dismissal that arrives after the request already settled (backdrop
 * plus Back, say) is ignored, so it can neither settle the same promise twice nor close the next
 * request in line.
 */
export function settleBottomConfirm(id: number, confirmed: boolean): void {
  if (!active || active.id !== id) return;
  const settled = active;
  active = queued[0] ?? null;
  queued = queued.slice(1);
  publish();
  settled.resolve(confirmed);
}

/** Settles every open request `false`. Called when the lower surface unmounts. */
export function resetBottomConfirmDialogs(): void {
  const open = active ? [active, ...queued] : queued;
  if (open.length === 0 && snapshot.active === null && snapshot.queued.length === 0) return;
  active = null;
  queued = [];
  publish();
  for (const request of open) request.resolve(false);
}
