import { describe, expect, it } from "vitest";
import { createVisibleWorkspaceStore } from "./visible-workspace";

const a = { serverId: "host", workspaceId: "a" };
const b = { serverId: "host", workspaceId: "b" };

describe("visible workspace owner", () => {
  it("starts unready without treating a remembered selection as visible", () => {
    const store = createVisibleWorkspaceStore();
    expect(store.getSnapshot()).toEqual({ selection: null, ready: false });
  });

  it("keeps B when A releases after B publishes and clears when B releases", () => {
    const store = createVisibleWorkspaceStore();
    const releaseA = store.publish({ selection: a, ready: true });
    const releaseB = store.publish({ selection: b, ready: true });
    releaseA();
    expect(store.getSnapshot()).toEqual({ selection: b, ready: true });
    releaseB();
    expect(store.getSnapshot()).toEqual({ selection: null, ready: false });
  });

  it("does not revive an older retained workspace when the latest owner leaves", () => {
    const store = createVisibleWorkspaceStore();
    const releaseA = store.publish({ selection: a, ready: true });
    const releaseB = store.publish({ selection: b, ready: true });
    releaseB();
    expect(store.getSnapshot()).toEqual({ selection: null, ready: false });
    releaseA();
    expect(store.getSnapshot()).toEqual({ selection: null, ready: false });
  });

  it("invalidates old owners even when the selection is unchanged", () => {
    const store = createVisibleWorkspaceStore();
    const releaseOnline = store.publish({ selection: a, ready: true });
    const releaseOffline = store.publish({ selection: a, ready: false });
    releaseOnline();
    expect(store.getSnapshot()).toEqual({ selection: a, ready: false });
    releaseOffline();
    expect(store.getSnapshot()).toEqual({ selection: null, ready: false });
  });

  it("notifies both roots when readiness changes and unsubscribes independently", () => {
    const store = createVisibleWorkspaceStore();
    const upper: boolean[] = [];
    const lower: boolean[] = [];
    const unsubscribe = store.subscribe(() => upper.push(store.getSnapshot().ready));
    store.subscribe(() => lower.push(store.getSnapshot().ready));
    store.publish({ selection: a, ready: false });
    const release = store.publish({ selection: a, ready: true });
    unsubscribe();
    release();
    expect(upper).toEqual([false, true]);
    expect(lower).toEqual([false, true, false]);
  });
});
