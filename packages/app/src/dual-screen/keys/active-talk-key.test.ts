import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearActiveTalkKey,
  getActiveTalkKey,
  setActiveTalkKey,
  subscribeActiveTalkKey,
} from "./active-talk-key";

describe("activeTalkKey", () => {
  afterEach(() => {
    clearActiveTalkKey();
  });

  it("sets and reads the locked physical talk key", () => {
    expect(getActiveTalkKey()).toBeNull();

    const owner = {};
    setActiveTalkKey("r1", owner);
    expect(getActiveTalkKey()).toBe("r1");

    setActiveTalkKey("l2", owner);
    expect(getActiveTalkKey()).toBe("l2");
  });

  it("clears when given the matching owner token or no token, and ignores a mismatched token", () => {
    const owner = {};
    const otherOwner = {};

    setActiveTalkKey("r1", owner);
    expect(getActiveTalkKey()).toBe("r1");

    // Wrong owner token must not clear an active hold owned by another instance.
    clearActiveTalkKey(otherOwner);
    expect(getActiveTalkKey()).toBe("r1");

    // Matching token clears it.
    clearActiveTalkKey(owner);
    expect(getActiveTalkKey()).toBeNull();

    // Unconditional clear (no owner argument) clears regardless of owner.
    setActiveTalkKey("y", owner);
    clearActiveTalkKey();
    expect(getActiveTalkKey()).toBeNull();
  });

  it("notifies subscribers on real state changes and stops notifying after unsubscribe", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeActiveTalkKey(listener);
    const owner = {};
    const wrongOwner = {};

    setActiveTalkKey("r1", owner);
    expect(listener).toHaveBeenCalledTimes(1);

    // No-op write with same key and owner does not emit redundant notifications.
    setActiveTalkKey("r1", owner);
    expect(listener).toHaveBeenCalledTimes(1);

    // Rejected clear with wrong token does not notify.
    clearActiveTalkKey(wrongOwner);
    expect(listener).toHaveBeenCalledTimes(1);

    clearActiveTalkKey(owner);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    setActiveTalkKey("x", owner);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
