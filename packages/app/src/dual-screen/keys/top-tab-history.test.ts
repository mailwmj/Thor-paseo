import { describe, expect, it } from "vitest";
import {
  createTopTabHistory,
  firstLiveTopTabEntry,
  previousTopTabEntries,
  pushTopTabEntry,
  topTabEntriesEqual,
  type TopTabEntry,
} from "./top-tab-history";

function entry(tabId: string, workspaceId = "wks_a"): TopTabEntry {
  return { serverId: "srv_1", workspaceId, tabId };
}

describe("upper tab history", () => {
  it("compares entries by full identity, not by tab id", () => {
    expect(topTabEntriesEqual(entry("t1"), entry("t1"))).toBe(true);
    expect(topTabEntriesEqual(entry("t1"), entry("t1", "wks_b"))).toBe(false);
    expect(topTabEntriesEqual(entry("t1"), null)).toBe(false);
    expect(topTabEntriesEqual(null, null)).toBe(true);
  });

  it("puts the tab being left on the stack and never the tab on screen", () => {
    let stack: TopTabEntry[] = [];
    stack = pushTopTabEntry(stack, entry("t0"), entry("t1"));
    expect(stack).toEqual([entry("t0")]);
    // Another render of the same tab is not a visit.
    expect(pushTopTabEntry(stack, entry("t1"), entry("t1"))).toEqual([entry("t0")]);
  });

  it("drops an older visit of the tab being entered, so it cannot offer the tab on screen", () => {
    const stack = [entry("t1"), entry("t2")];
    expect(pushTopTabEntry(stack, entry("t2"), entry("t1"))).toEqual([entry("t2")]);
  });

  it("keeps the stack bounded", () => {
    let stack: TopTabEntry[] = [];
    for (let index = 0; index < 5; index += 1) {
      stack = pushTopTabEntry(stack, entry(`t${index}`), entry(`t${index + 1}`), 2);
    }
    expect(stack).toEqual([entry("t3"), entry("t4")]);
  });

  it("offers the previous tabs newest first, without the tab on screen", () => {
    expect(previousTopTabEntries([entry("t0"), entry("t1")], entry("t1"))).toEqual([entry("t0")]);
    expect(previousTopTabEntries([entry("t0"), entry("t1")], entry("t9"))).toEqual([
      entry("t1"),
      entry("t0"),
    ]);
    expect(previousTopTabEntries([], entry("t1"))).toEqual([]);
  });

  it("toggles back to where the user came from on a second Select", () => {
    const history = createTopTabHistory();
    history.visit(entry("t0"));
    history.visit(entry("t1"));
    expect(history.previousCandidates()[0]).toEqual(entry("t0"));
    // Selecting t0: the subscription then reports it, which is what puts t1 back on the stack.
    history.visit(entry("t0"));
    expect(history.previousCandidates()[0]).toEqual(entry("t1"));
  });

  it("ignores a missing upper tab instead of recording one", () => {
    const history = createTopTabHistory();
    history.visit(entry("t0"));
    history.visit(null);
    expect(history.getCurrent()).toEqual(entry("t0"));
    expect(history.previousCandidates()).toEqual([]);
  });
});

describe("finding a tab Select can actually show", () => {
  it("skips a tab that was closed since it was visited", () => {
    const candidates = [entry("t1"), entry("t0")];
    expect(firstLiveTopTabEntry(candidates, (item) => item.tabId === "t0")).toEqual(entry("t0"));
    expect(firstLiveTopTabEntry(candidates, () => false)).toBeNull();
    expect(firstLiveTopTabEntry([], () => true)).toBeNull();
  });
});
