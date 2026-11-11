/** @vitest-environment jsdom */
/**
 * THOR(p2-31) item 5: the upper browser tab's address bar.
 *
 * Two things have to hold. On the dual-screen top screen the bar opens for typing — by tapping an
 * address that is already showing a page, and by an entry that opened the tab for its address — and
 * Enter loads what was typed. On a single screen, and with the switch off, nothing opens it: the row
 * stays the read-only address upstream draws.
 */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { normalizeBrowserAddress } from "@/dual-screen/console/browser-address";
import { BLANK_BROWSER_URL } from "@/dual-top-pages";
import {
  displayBrowserAddress,
  tracksBrowserNavigation,
  useBrowserAddressEdit,
} from "./address-edit";

function renderEdit(input: { url?: string; editable?: boolean; requested?: boolean }) {
  const onCommit = vi.fn();
  const onRequestTaken = vi.fn();
  const view = renderHook(() =>
    useBrowserAddressEdit({
      url: input.url ?? "https://devbox.example.ts.net/app",
      editable: input.editable ?? true,
      requested: input.requested ?? false,
      onRequestTaken,
      normalize: normalizeBrowserAddress,
      onCommit,
    }),
  );
  return { ...view, onCommit, onRequestTaken };
}

describe("displayBrowserAddress", () => {
  it("shows nothing for the placeholder document a blank tab sits on", () => {
    expect(displayBrowserAddress(BLANK_BROWSER_URL)).toBe("");
    expect(displayBrowserAddress("https://devbox.example.ts.net/app")).toBe(
      "https://devbox.example.ts.net/app",
    );
  });
});

describe("tracksBrowserNavigation", () => {
  it("skips the placeholder document only on the dual-screen top screen", () => {
    // THOR(p2-31) audit: the skip used to be unconditional, so a single screen's tab stopped
    // following a navigation to about:blank (url, title and back state all froze).
    expect(tracksBrowserNavigation({ url: BLANK_BROWSER_URL, addressEditable: true })).toBe(false);
    expect(tracksBrowserNavigation({ url: BLANK_BROWSER_URL, addressEditable: false })).toBe(true);
  });

  it("always tracks a real page", () => {
    for (const addressEditable of [true, false]) {
      expect(
        tracksBrowserNavigation({ url: "https://devbox.example.ts.net/app", addressEditable }),
      ).toBe(true);
    }
  });
});

describe("useBrowserAddressEdit on the dual-screen top screen", () => {
  it("starts closed, showing the page's own address", () => {
    const { result } = renderEdit({});
    expect(result.current.draft).toBeNull();
  });

  it("opens for typing when the address is tapped, starting from the current address", () => {
    const { result } = renderEdit({});
    act(() => result.current.beginEdit());
    expect(result.current.draft).toBe("https://devbox.example.ts.net/app");
  });

  it("opens for typing when an entry opened this tab for its address", () => {
    // A blank tab opens with an empty field, so the first keystroke is not appended to about:blank.
    const { result, onRequestTaken } = renderEdit({ url: BLANK_BROWSER_URL, requested: true });
    expect(result.current.draft).toBe("");
    // The ask is taken once, so the editor does not reopen on every render of a mounted pane.
    expect(onRequestTaken).toHaveBeenCalledTimes(1);
  });

  it("commits the normalized address on Enter and closes", () => {
    const { result, onCommit } = renderEdit({});
    act(() => result.current.beginEdit());
    act(() => result.current.change("localhost:5173"));
    act(() => result.current.submit());
    expect(onCommit).toHaveBeenCalledWith("http://localhost:5173/");
    expect(result.current.draft).toBeNull();
    expect(result.current.rejected).toBe(false);
  });

  it("keeps the text and says so when the address is not one a tab can open", () => {
    const { result, onCommit } = renderEdit({});
    act(() => result.current.beginEdit());
    act(() => result.current.change("mailto:someone@example.com"));
    act(() => result.current.submit());
    expect(onCommit).not.toHaveBeenCalled();
    expect(result.current.rejected).toBe(true);
    expect(result.current.draft).toBe("mailto:someone@example.com");
  });

  it("closes without loading anything when the editor loses focus", () => {
    const { result, onCommit } = renderEdit({});
    act(() => result.current.beginEdit());
    act(() => result.current.change("devbox.example.ts.net"));
    act(() => result.current.cancel());
    expect(result.current.draft).toBeNull();
    expect(onCommit).not.toHaveBeenCalled();
  });
});

describe("useBrowserAddressEdit on a single screen", () => {
  it("never opens the bar", () => {
    const { result } = renderEdit({ editable: false });
    act(() => result.current.beginEdit());
    expect(result.current.draft).toBeNull();
  });

  it("takes an ask without opening an editor", () => {
    const { result, onRequestTaken } = renderEdit({ editable: false, requested: true });
    expect(onRequestTaken).toHaveBeenCalledTimes(1);
    expect(result.current.draft).toBeNull();
  });
});
