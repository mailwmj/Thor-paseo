import { describe, expect, it } from "vitest";
import {
  DEFAULT_PAD_BINDINGS,
  PadBindingsSchema,
  assignPadAction,
  logicalKeyFor,
  padActionAt,
  physicalKeyForAction,
  physicalKeyForLogical,
  resetAllPadBindings,
  resetPadAction,
} from "./pad-bindings";

describe("pad bindings", () => {
  it("swaps conflicting press actions without mutating the original (rule 1)", () => {
    expect(assignPadAction(DEFAULT_PAD_BINDINGS, "focus-input", "x")).toEqual({
      ok: true,
      bindings: {
        ...DEFAULT_PAD_BINDINGS,
        actions: { ...DEFAULT_PAD_BINDINGS.actions, "focus-input": "x", "send-to-top": "y" },
      },
    });
    expect(DEFAULT_PAD_BINDINGS.actions["focus-input"]).toBe("y");
  });
  it("leaves the displaced action unbound when the new occupant was unbound (rule 1)", () => {
    const bindings = {
      ...DEFAULT_PAD_BINDINGS,
      actions: { ...DEFAULT_PAD_BINDINGS.actions, "focus-input": null },
    };
    expect(assignPadAction(bindings, "focus-input", "x")).toEqual({
      ok: true,
      bindings: {
        ...bindings,
        actions: { ...bindings.actions, "focus-input": "x", "send-to-top": null },
      },
    });
  });
  it("keeps press and hold independent on the same physical key (rules 1, 4)", () => {
    const result = assignPadAction(DEFAULT_PAD_BINDINGS, "push-to-talk", "r1");
    if (!result.ok) throw new Error(result.reason);
    expect(padActionAt(result.bindings, "r1", "hold")).toBe("push-to-talk");
    expect(padActionAt(result.bindings, "r1", "press")).toBe("reminder-next");
    expect(padActionAt(result.bindings, "y", "hold")).toBeNull();
    expect(physicalKeyForAction(result.bindings, "push-to-talk")).toBe("r1");
  });
  it("rejects unbinding the terminal toggle and direct or swapped x/y bindings (rule 2)", () => {
    expect(assignPadAction(DEFAULT_PAD_BINDINGS, "toggle-terminal-pass-through", null)).toEqual({
      ok: false,
      reason: "terminal-toggle-required",
    });
    for (const key of ["x", "y"] as const) {
      expect(assignPadAction(DEFAULT_PAD_BINDINGS, "toggle-terminal-pass-through", key)).toEqual({
        ok: false,
        reason: "terminal-toggle-key",
      });
      expect(
        assignPadAction(DEFAULT_PAD_BINDINGS, key === "x" ? "send-to-top" : "focus-input", "l3"),
      ).toEqual({ ok: false, reason: "terminal-toggle-key" });
    }
  });
  it("rejects indirectly unbinding the terminal toggle but permits safe swaps (rule 2)", () => {
    const bindings = {
      ...DEFAULT_PAD_BINDINGS,
      actions: { ...DEFAULT_PAD_BINDINGS.actions, "new-agent": null },
    };
    expect(assignPadAction(bindings, "new-agent", "l3")).toEqual({
      ok: false,
      reason: "terminal-toggle-required",
    });
    const result = assignPadAction(DEFAULT_PAD_BINDINGS, "toggle-terminal-pass-through", "start");
    if (!result.ok) throw new Error(result.reason);
    expect(result.bindings.actions["new-agent"]).toBe("l3");
  });
  it("swaps A/B identities and hints while preserving physical action bindings (rule 3)", () => {
    const bindings = { ...DEFAULT_PAD_BINDINGS, swapAB: true };
    expect(logicalKeyFor(bindings, "a")).toBe("b");
    expect(logicalKeyFor(bindings, "b")).toBe("a");
    expect(logicalKeyFor(bindings, "dpad-up")).toBe("dpad-up");
    expect(physicalKeyForLogical(bindings, "a")).toBe("b");
    expect(physicalKeyForLogical(bindings, "b")).toBe("a");
    expect(physicalKeyForAction(bindings, "send-to-top")).toBe("x");
    expect(padActionAt(bindings, "a", "press")).toBeNull();
  });
  it("resets one action using conflict rules and resets everything (rule 1)", () => {
    const result = assignPadAction(DEFAULT_PAD_BINDINGS, "send-to-top", "y");
    if (!result.ok) throw new Error(result.reason);
    expect(resetPadAction(result.bindings, "send-to-top")).toEqual({
      ok: true,
      bindings: DEFAULT_PAD_BINDINGS,
    });
    expect(resetAllPadBindings()).toEqual(DEFAULT_PAD_BINDINGS);
  });
  it("validates fixed keys, version, conflicts and toggle safety at persistence boundary (rules 2, 3, 7)", () => {
    expect(PadBindingsSchema.safeParse(DEFAULT_PAD_BINDINGS).success).toBe(true);
    for (const key of ["a", "b", "dpad-up", "dpad-down", "dpad-left", "dpad-right", "unknown"]) {
      expect(
        PadBindingsSchema.safeParse({
          ...DEFAULT_PAD_BINDINGS,
          actions: { ...DEFAULT_PAD_BINDINGS.actions, "send-to-top": key },
        }).success,
      ).toBe(false);
    }
    for (const key of [null, "x", "y"]) {
      expect(
        PadBindingsSchema.safeParse({
          ...DEFAULT_PAD_BINDINGS,
          actions: { ...DEFAULT_PAD_BINDINGS.actions, "toggle-terminal-pass-through": key },
        }).success,
      ).toBe(false);
    }
    expect(PadBindingsSchema.safeParse({ ...DEFAULT_PAD_BINDINGS, version: 2 }).success).toBe(
      false,
    );
    expect(
      PadBindingsSchema.safeParse({
        ...DEFAULT_PAD_BINDINGS,
        actions: { ...DEFAULT_PAD_BINDINGS.actions, "focus-input": "x" },
      }).success,
    ).toBe(false);
    expect(PadBindingsSchema.safeParse({ version: 1, swapAB: false, actions: {} }).success).toBe(
      false,
    );
  });
});
