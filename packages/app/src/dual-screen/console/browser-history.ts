/**
 * THOR(browser): the one browser tab that answers for the B key (P2-15).
 *
 * Going back inside a page is the WebView's own history, so only the view can do it. The upper
 * screen keeps every mounted tab alive behind `RetainedPanel`, so the visible browser pane is the
 * one that registers; the key host reads this at press time, and B falls back to the ordinary
 * layers when nothing is registered or the registered page has no history left.
 */
export interface ThorBrowserHistoryHandle {
  canGoBack(): boolean;
  goBack(): void;
}

let current: ThorBrowserHistoryHandle | null = null;

/** Called by the visible browser pane; the returned cleanup only detaches its own handle. */
export function attachBrowserHistory(handle: ThorBrowserHistoryHandle): () => void {
  current = handle;
  return () => {
    if (current === handle) current = null;
  };
}

/** Whether the visible browser tab can go back inside its page right now. */
export function browserHistoryCanGoBack(): boolean {
  return current?.canGoBack() ?? false;
}

export function browserHistoryGoBack(): void {
  current?.goBack();
}
