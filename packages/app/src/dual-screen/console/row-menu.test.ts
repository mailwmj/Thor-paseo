import { describe, expect, it, vi } from "vitest";
import { openThorRowMenu, registerThorRowMenu } from "./row-menu";

/**
 * The row menus the A hold can reach (ux-11 C). The registry is a module singleton because the hold
 * runs in the upper root and the rows register from the lower tree; this suite is the whole
 * contract between the two.
 */
describe("row menu registry", () => {
  it("opens the menu registered for the focused row", () => {
    const open = vi.fn();
    const unregister = registerThorRowMenu("console-agent-row-focus-ag-1", open);
    expect(openThorRowMenu("console-agent-row-focus-ag-1")).toBe(true);
    expect(open).toHaveBeenCalledTimes(1);
    unregister();
  });

  it("answers false with no cursor, or a cursor on a row with no menu", () => {
    const unregister = registerThorRowMenu("console-agent-row-focus-ag-1", vi.fn());
    expect(openThorRowMenu(null)).toBe(false);
    expect(openThorRowMenu("console-agent-row-focus-ag-2")).toBe(false);
    unregister();
  });

  it("forgets a row that left the screen", () => {
    const open = vi.fn();
    const unregister = registerThorRowMenu("console-status-focus-srv-1:ws-1", open);
    unregister();
    expect(openThorRowMenu("console-status-focus-srv-1:ws-1")).toBe(false);
    expect(open).not.toHaveBeenCalled();
  });

  it("keeps the newest registration when a row re-registers before its cleanup", () => {
    // React re-runs the row's registration effect when the row's id changes: the cleanup of the old
    // id arrives after the new one is in place, and must not take the new opener with it.
    const first = vi.fn();
    const second = vi.fn();
    const unregisterFirst = registerThorRowMenu("row", first);
    registerThorRowMenu("row", second);
    unregisterFirst();
    expect(openThorRowMenu("row")).toBe(true);
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });
});
