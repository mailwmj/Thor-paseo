import { describe, expect, it } from "vitest";
import type { StateStorage } from "zustand/middleware";
import { createPadBindingStore } from "./pad-binding-store";
import { DEFAULT_PAD_BINDINGS } from "./pad-bindings";

function memoryStorage(raw: string | null = null): StateStorage {
  const entries = new Map<string, string>();
  if (raw !== null) entries.set("thor-pad-bindings", raw);
  return {
    getItem(name) {
      return entries.get(name) ?? null;
    },
    setItem(name, value) {
      entries.set(name, value);
    },
    removeItem(name) {
      entries.delete(name);
    },
  };
}

describe("persisted pad bindings", () => {
  it("persists local swap and action changes and hydrates them after restart (rule 7)", async () => {
    const storage = memoryStorage();
    const store = createPadBindingStore(storage);
    await store.persist.rehydrate();
    store.getState().setSwapAB(true);
    expect(store.getState().assignAction("push-to-talk", "r1").ok).toBe(true);
    const expected = {
      ...DEFAULT_PAD_BINDINGS,
      swapAB: true,
      actions: { ...DEFAULT_PAD_BINDINGS.actions, "push-to-talk": "r1" },
    };
    expect(JSON.parse(String(await storage.getItem("thor-pad-bindings")))).toEqual({
      state: { bindings: expected },
      version: 0,
    });
    const restored = createPadBindingStore(storage);
    await restored.persist.rehydrate();
    expect(restored.getState().bindings).toEqual(expected);
  });
  it("returns defaults and removes corrupt JSON or invalid persisted bindings (rule 7)", async () => {
    const invalid = [
      "{bad json",
      "null",
      JSON.stringify({ state: { bindings: { ...DEFAULT_PAD_BINDINGS, version: 2 } }, version: 0 }),
      JSON.stringify({
        state: {
          bindings: {
            ...DEFAULT_PAD_BINDINGS,
            actions: { ...DEFAULT_PAD_BINDINGS.actions, "toggle-terminal-pass-through": null },
          },
        },
        version: 0,
      }),
      JSON.stringify({
        state: {
          bindings: {
            ...DEFAULT_PAD_BINDINGS,
            actions: { ...DEFAULT_PAD_BINDINGS.actions, "focus-input": "x" },
          },
        },
        version: 0,
      }),
      JSON.stringify({
        state: {
          bindings: {
            ...DEFAULT_PAD_BINDINGS,
            actions: { ...DEFAULT_PAD_BINDINGS.actions, "send-to-top": "a" },
          },
        },
        version: 0,
      }),
    ];
    for (const raw of invalid) {
      const storage = memoryStorage(raw);
      const store = createPadBindingStore(storage);
      await store.persist.rehydrate();
      expect(store.getState().bindings).toEqual(DEFAULT_PAD_BINDINGS);
      expect(await storage.getItem("thor-pad-bindings")).toBeNull();
    }
  });
  it("exposes rejection without changing saved bindings and supports single/all resets (rules 1, 2, 7)", async () => {
    const storage = memoryStorage();
    const store = createPadBindingStore(storage);
    await store.persist.rehydrate();
    expect(store.getState().assignAction("focus-input", "l3")).toEqual({
      ok: false,
      reason: "terminal-toggle-key",
    });
    expect(store.getState().bindings).toEqual(DEFAULT_PAD_BINDINGS);
    expect(await storage.getItem("thor-pad-bindings")).toBeNull();
    store.getState().assignAction("focus-input", "x");
    expect(store.getState().resetAction("focus-input")).toEqual({
      ok: true,
      bindings: DEFAULT_PAD_BINDINGS,
    });
    store.getState().setSwapAB(true);
    store.getState().resetAll();
    expect(store.getState().bindings).toEqual(DEFAULT_PAD_BINDINGS);
  });
});
