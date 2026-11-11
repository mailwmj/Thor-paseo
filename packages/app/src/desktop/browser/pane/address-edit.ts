import { useCallback, useEffect, useState } from "react";
import { BLANK_BROWSER_URL } from "@/dual-top-pages";

/**
 * THOR(p2-31) item 5: the upper browser tab's address bar, editable.
 *
 * The state machine lives here rather than in the pane so it can be exercised without a WebView: the
 * row is read-only until it is opened (by tapping it, or because a lower-screen entry opened this tab
 * for its address), Enter commits a normalized address, and anything a tab cannot load stays in the
 * editor with `rejected` set. With `editable` false — a single screen, or a build without the switch —
 * nothing can open it, which is the upstream read-only row.
 */
export interface BrowserAddressEdit {
  /** The text being typed, or null while the row shows the page's own address. */
  draft: string | null;
  /** True when what was submitted is not an address a browser tab can open. */
  rejected: boolean;
  beginEdit: () => void;
  change: (text: string) => void;
  cancel: () => void;
  submit: () => void;
}

export interface BrowserAddressEditInput {
  /** The address the page is on now. */
  url: string;
  /** Whether this row may be opened at all. */
  editable: boolean;
  /** The tab was opened for its address bar, so open the editor once. */
  requested?: boolean;
  /** Called once when `requested` has been acted on. */
  onRequestTaken?: () => void;
  /** The address to load, or null when the text is not one. */
  normalize: (text: string) => string | null;
  /** Load `url` in this tab and record it. */
  onCommit: (url: string) => void;
}

/**
 * THOR(p2-31): whether a navigation step belongs in the tab's record.
 *
 * The placeholder document a blank tab sits on is not a page: writing it into the record would rename
 * the tab the entry opened. Only the dual-screen top screen has such tabs, so a single screen follows
 * every navigation it always did, `about:blank` included.
 */
export function tracksBrowserNavigation(input: { url: string; addressEditable: boolean }): boolean {
  return !(input.addressEditable && input.url === BLANK_BROWSER_URL);
}

/**
 * A blank tab shows no address: naming the placeholder document the WebView sits on would read as a
 * page the person opened.
 */
export function displayBrowserAddress(url: string): string {
  return url === BLANK_BROWSER_URL ? "" : url;
}

export function useBrowserAddressEdit(input: BrowserAddressEditInput): BrowserAddressEdit {
  const { editable, normalize, onCommit, onRequestTaken, requested, url } = input;
  const [draft, setDraft] = useState<string | null>(null);
  const [rejected, setRejected] = useState(false);

  const beginEdit = useCallback(() => {
    if (!editable) return;
    setRejected(false);
    setDraft(displayBrowserAddress(url));
  }, [editable, url]);

  useEffect(() => {
    if (!requested) return;
    onRequestTaken?.();
    if (!editable) return;
    setRejected(false);
    setDraft(displayBrowserAddress(url));
  }, [editable, onRequestTaken, requested, url]);

  const change = useCallback((text: string) => {
    setDraft(text);
    setRejected(false);
  }, []);

  const cancel = useCallback(() => {
    setDraft(null);
    setRejected(false);
  }, []);

  const submit = useCallback(() => {
    const nextUrl = normalize(draft ?? "");
    if (!nextUrl) {
      setRejected(true);
      return;
    }
    setDraft(null);
    setRejected(false);
    onCommit(nextUrl);
  }, [draft, normalize, onCommit]);

  return { draft, rejected, beginEdit, change, cancel, submit };
}
