import { bottomSurfaceFocus } from "@/composer/bottom-surface-focus";
import { useDualScreenStore } from "@/dual-screen/dual-screen-store";

/**
 * THOR(smallfix-1): the lower editor's way of raising its keyboard, with one retry.
 *
 * A cold start leaves the composer's field holding view focus while the IME has not claimed this
 * window yet (`thor-results/P1.6-F1/attempts/diag-touch-coldstart.txt`: `diag focus old=null
 * new=ReactEditText` at mount, then `imeVisible=false` on every later read until the screen is
 * tapped). X goes through RN's `focus()`, which asks `showSoftInput` for a field the input method
 * does not serve yet; Android drops the request. The field stays focused, so JS sees a focused
 * editor, the dock expands — and the keyboard never appears, which is also why the next B could not
 * put it away. The native tap repair (`BottomScreenHost.requestKeyboard`) exists for the same
 * reason and retries once as well.
 *
 * RN calls `showSoftInput` again for an already focused field, so pressing the same entry point a
 * second time is the whole repair. One attempt, not a loop: it only runs while the editor still
 * holds focus and the surface reports no keyboard.
 */
export const BOTTOM_EDITOR_FOCUS_RETRY_MS = 250;

let pending: ReturnType<typeof setTimeout> | null = null;
const noTargetListeners = new Set<() => void>();

function cancelPendingRetry(): void {
  if (pending === null) return;
  clearTimeout(pending);
  pending = null;
}

/** A key that puts the keyboard away also cancels the retry an earlier press armed. */
export function cancelBottomEditorFocusRetry(): void {
  cancelPendingRetry();
}

/**
 * Subscribes to `focus-input` presses that find no editable lower composer mounted, so the
 * disabled dock can play its inline shake hint without claiming focus.
 */
export function subscribeBottomEditorNoTarget(listener: () => void): () => void {
  noTargetListeners.add(listener);
  return () => {
    noTargetListeners.delete(listener);
  };
}

function notifyBottomEditorNoTarget(): void {
  for (const listener of noTargetListeners) listener();
}

export function focusBottomEditor(): void {
  cancelPendingRetry();
  if (!bottomSurfaceFocus.focus()) {
    notifyBottomEditorNoTarget();
    return;
  }
  pending = setTimeout(() => {
    pending = null;
    // The user may have left the editor (a tap elsewhere, a page change) before this fired.
    if (!bottomSurfaceFocus.holdsFocus()) return;
    if (useDualScreenStore.getState().ime.bottomPx > 0) return;
    bottomSurfaceFocus.focus();
  }, BOTTOM_EDITOR_FOCUS_RETRY_MS);
}
