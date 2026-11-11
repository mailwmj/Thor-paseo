import { create } from "zustand";

/**
 * THOR(p2-31) item 5: the upper browser tab's address bar is editable, and an entry that opens a
 * fresh tab asks for that bar to be focused.
 *
 * The pane is a panel inside the upper workspace, so the request travels through a store both roots
 * share instead of through props. It carries the browser it is for: a retained pane stays mounted
 * while another tab is on screen, and only the tab that was asked for may open its editor.
 */
interface BrowserAddressEditState {
  /** The browser whose address bar should open for typing, until that pane takes it. */
  pendingBrowserId: string | null;
  request: (browserId: string) => void;
  consume: (browserId: string) => void;
}

export const useBrowserAddressEditStore = create<BrowserAddressEditState>((set, get) => ({
  pendingBrowserId: null,
  request: (browserId) => set({ pendingBrowserId: browserId }),
  consume: (browserId) => {
    if (get().pendingBrowserId !== browserId) return;
    set({ pendingBrowserId: null });
  },
}));

/** Asks `browserId`'s address bar to open for typing. */
export function requestBrowserAddressEdit(browserId: string): void {
  useBrowserAddressEditStore.getState().request(browserId);
}

/**
 * Whether this pane was asked to open its address bar. The pane opens its editor on this and then
 * calls `consumeBrowserAddressEdit`, so the request opens the bar once rather than on every render.
 */
export function useBrowserAddressEditRequest(browserId: string): boolean {
  const pending = useBrowserAddressEditStore((state) => state.pendingBrowserId === browserId);
  return pending;
}

/** Marks the request as taken, so the bar does not reopen when this pane re-renders. */
export function consumeBrowserAddressEdit(browserId: string): void {
  useBrowserAddressEditStore.getState().consume(browserId);
}
