import { describe, expect, it } from "vitest";
import {
  consumeBrowserAddressEdit,
  requestBrowserAddressEdit,
  useBrowserAddressEditStore,
} from "./browser-address-edit";

/**
 * THOR(p2-31) item 5: the ask that opens an upper browser tab's address bar.
 *
 * The ask names one tab: the upper screen keeps every mounted tab alive, and a retained pane must not
 * open its editor because another tab was opened for its address.
 */
describe("browser address edit requests", () => {
  it("holds the tab that was asked for and clears when that tab takes it", () => {
    requestBrowserAddressEdit("browser-1");
    expect(useBrowserAddressEditStore.getState().pendingBrowserId).toBe("browser-1");

    consumeBrowserAddressEdit("browser-1");
    expect(useBrowserAddressEditStore.getState().pendingBrowserId).toBeNull();
  });

  it("is not taken by a tab that was not asked for", () => {
    requestBrowserAddressEdit("browser-1");
    consumeBrowserAddressEdit("browser-2");
    expect(useBrowserAddressEditStore.getState().pendingBrowserId).toBe("browser-1");
  });

  it("follows the newest ask", () => {
    requestBrowserAddressEdit("browser-1");
    requestBrowserAddressEdit("browser-2");
    consumeBrowserAddressEdit("browser-1");
    expect(useBrowserAddressEditStore.getState().pendingBrowserId).toBe("browser-2");
  });
});
