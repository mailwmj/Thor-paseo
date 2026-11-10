import { useCallback, useEffect, useState } from "react";

/**
 * THOR(ux-11 C): the menu a lower-screen row opens by a long press, found by the cursor's id.
 *
 * A module singleton for the same reason the cursor is one: native publishes gamepad presses from
 * the upper root, so the A hold runs there, while the rows are registered by the lower screen's own
 * tree. The focus id is the only handle both sides share.
 *
 * A row registers what its menu is; the hold asks whatever the cursor is on. A row with nothing
 * registered — a plain row, a header — stays a plain tap.
 */
type OpenRowMenu = () => void;

/**
 * How long a press on a row lasts before it is the row's menu: the touch long press and the pad's A
 * hold are the same gesture with the same length, so they are one number.
 */
export const ROW_MENU_HOLD_MS = 500;

const openers = new Map<string, OpenRowMenu>();

/** Registers one row's menu. Returns the unregister, for the row's effect cleanup. */
export function registerThorRowMenu(focusId: string, open: OpenRowMenu): () => void {
  openers.set(focusId, open);
  return () => {
    if (openers.get(focusId) === open) openers.delete(focusId);
  };
}

/** Opens the focused row's menu. `false` when the cursor is on a row that has none. */
export function openThorRowMenu(focusId: string | null): boolean {
  if (!focusId) return false;
  const open = openers.get(focusId);
  if (!open) return false;
  open();
  return true;
}

export interface ThorRowMenu {
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Stable opener, for a row's `onLongPress` and for the pad's registry. */
  openMenu: () => void;
  /** The shape `ContextMenu` wants from `onOpenChange`. */
  onOpenChange: (open: boolean) => void;
}

/**
 * The row's own menu state, registered for the A hold.
 *
 * `focusId` is the id the row gives `useThorFocusable` — the cursor keeps that id while the row is
 * on screen, so a menu opened from the pad lands on the row the ring is drawn around. `enabled` is
 * false for a row that has no menu (a reminder whose workspace this host does not know): the hold
 * then finds nothing and the press stays the tap it was.
 */
export function useThorRowMenu(focusId: string, enabled = true): ThorRowMenu {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    return registerThorRowMenu(focusId, () => setOpen(true));
  }, [enabled, focusId]);
  const handleOpenChange = useCallback((next: boolean) => setOpen(next), []);
  const openMenu = useCallback(() => setOpen(true), []);
  return { open, setOpen, openMenu, onOpenChange: handleOpenChange };
}
