import { describe, expect, it } from "vitest";
import { getBuiltInLaunchOrder, insertLaunchItemAfter } from "./catalog";

describe("getBuiltInLaunchOrder", () => {
  it("leads with creating work in a primary pane", () => {
    expect(getBuiltInLaunchOrder("primary")).toEqual([
      "agent",
      "terminal",
      "changes",
      "diff",
      "files",
      "browser",
      "pullRequest",
    ]);
  });

  it("leads with companion tools in a supporting pane", () => {
    expect(getBuiltInLaunchOrder("supporting")).toEqual([
      "changes",
      "terminal",
      "diff",
      "files",
      "agent",
      "browser",
      "pullRequest",
    ]);
  });
});

// THOR(browser): "打开网址" opens no tab of its own, so it sits next to the browser row it relates
// to and never replaces or reorders the built-in ones (card P2-15).
describe("insertLaunchItemAfter", () => {
  const items = [{ id: "agent" }, { id: "terminal" }, { id: "browser" }, { id: "pullRequest" }];
  const extra = { id: "browser-url" };

  it("puts the extra row straight after its anchor", () => {
    expect(insertLaunchItemAfter(items, extra, "browser").map((item) => item.id)).toEqual([
      "agent",
      "terminal",
      "browser",
      "browser-url",
      "pullRequest",
    ]);
  });

  it("falls to the end when the anchor is not in this menu", () => {
    expect(
      insertLaunchItemAfter(items.slice(0, 2), extra, "browser").map((item) => item.id),
    ).toEqual(["agent", "terminal", "browser-url"]);
  });

  it("leaves the menu untouched when there is no extra row", () => {
    expect(insertLaunchItemAfter(items, null, "browser")).toBe(items);
  });
});
