import { describe, expect, it } from "vitest";
import { createTerminalPassThroughMode } from "./terminal-pass-through-mode";

describe("L3's terminal pass-through switch", () => {
  it("passes the pad to the terminal by default", () => {
    expect(createTerminalPassThroughMode().getEnabled()).toBe(true);
  });

  it("mutes on one press and restores on the next", () => {
    const mode = createTerminalPassThroughMode();
    mode.toggle();
    expect(mode.getEnabled()).toBe(false);
    mode.toggle();
    expect(mode.getEnabled()).toBe(true);
  });

  it("starts from the default again once the terminal changes", () => {
    const mode = createTerminalPassThroughMode();
    mode.toggle();
    mode.reset();
    expect(mode.getEnabled()).toBe(true);
  });

  it("keeps every instance apart, so a test never inherits a muted switch", () => {
    const first = createTerminalPassThroughMode();
    const second = createTerminalPassThroughMode();
    first.toggle();
    expect(first.getEnabled()).toBe(false);
    expect(second.getEnabled()).toBe(true);
  });

  it("tells the lower editor when the switch flips, and stops when it unsubscribes", () => {
    const mode = createTerminalPassThroughMode();
    let notified = 0;
    const unsubscribe = mode.subscribe(() => {
      notified += 1;
    });

    mode.toggle();
    expect(notified).toBe(1);
    mode.reset();
    expect(notified).toBe(2);
    // Resetting an already-enabled switch changes nothing, so it says nothing.
    mode.reset();
    expect(notified).toBe(2);

    unsubscribe();
    mode.toggle();
    expect(notified).toBe(2);
  });
});
