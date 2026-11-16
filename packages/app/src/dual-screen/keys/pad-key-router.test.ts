import { afterEach, describe, expect, it } from "vitest";
import type { StateStorage } from "zustand/middleware";
import { createPadBindingStore } from "./pad-binding-store";
import type { GamepadKeyEvent } from "../native-contract";
import { DEFAULT_PAD_BINDINGS, type PadBindings } from "./pad-bindings";
import type { ThorKeyContext, ThorKeyIntent } from "./key-table";
import { beginPadCapture, createPadKeyRouter } from "./pad-key-router";

const FREE: ThorKeyContext = {
  keyboardVisible: false,
  approvalVisible: false,
  overlayVisible: false,
  conversationOpen: false,
  moreSubpageOpen: false,
  bottomTab: "input",
  browserCanGoBack: false,
  terminal: null,
  terminalPassThrough: false,
  focusVisible: true,
  focusOpenOnTop: false,
  focusTrapActive: false,
  readReminderCount: () => 2,
};
const cleanups = new Set<() => void>();
afterEach(() => {
  for (const stop of cleanups) stop();
  cleanups.clear();
});
function capture(onKey: Parameters<typeof beginPadCapture>[0], onCancel: () => void) {
  const stop = beginPadCapture(onKey, onCancel);
  cleanups.add(stop);
  return stop;
}
interface RigOptions {
  store?: ReturnType<typeof createPadBindingStore>;
  context?: ThorKeyContext;
}

function rig(options: RigOptions = {}) {
  let bindings: PadBindings = DEFAULT_PAD_BINDINGS;
  const intents: ThorKeyIntent[] = [];
  const speech: string[] = [];
  const pending = new Set<() => void>();
  let rowMenus = 0;
  const router = createPadKeyRouter({
    readBindings: () => (options.store ? options.store.getState().bindings : bindings),
    readHydrated: () => (options.store ? options.store.getState().hydrated : true),
    readContext: () => options.context ?? FREE,
    onIntent(intent) {
      intents.push(intent);
    },
    openFocusedRowMenu() {
      rowMenus++;
      return true;
    },
    speech: {
      start() {
        speech.push("start");
        return true;
      },
      confirm() {
        speech.push("confirm");
      },
      cancel() {
        speech.push("cancel");
      },
      stop() {
        speech.push("stop");
      },
    },
    schedule(run) {
      pending.add(run);
      return () => {
        pending.delete(run);
      };
    },
  });
  cleanups.add(router.dispose);
  return {
    intents,
    speech,
    get rowMenus() {
      return rowMenus;
    },
    get pendingCount() {
      return pending.size;
    },
    setBindings(next: PadBindings) {
      bindings = next;
    },
    fire() {
      const due = [...pending];
      pending.clear();
      due.forEach((run) => run());
    },
    press(keyName: string, action: GamepadKeyEvent["action"] = "down", repeatCount = 0) {
      router.handle({
        keyCode: 0,
        keyName,
        action,
        repeatCount,
        window: "bottom",
        deviceName: "pad",
        synthetic: false,
      });
    },
  };
}

describe("host pad routing and capture", () => {
  it("captures physical assignable downs, ignores A/dpad/repeats/ups and produces no intents", () => {
    const r = rig();
    const keys: string[] = [];
    let cancelled = 0;
    const stop = capture(
      (key) => keys.push(key),
      () => {
        cancelled++;
      },
    );
    r.press("BUTTON_Y");
    r.fire();
    r.press("BUTTON_Y", "up");
    r.press("BUTTON_A");
    r.press("BUTTON_A", "up");
    r.press("DPAD_UP");
    r.press("BUTTON_L1", "down", 1);
    r.press("BUTTON_START");
    r.press("BUTTON_B");
    expect(keys).toEqual(["y", "start"]);
    expect(cancelled).toBe(1);
    expect(r.intents).toEqual([]);
    expect(r.speech).toEqual([]);
    stop();
    r.press("BUTTON_R2");
    expect(r.intents).toEqual([{ kind: "workspace", delta: 1 }]);
  });
  it("uses the current swapped logical B to cancel capture", () => {
    const r = rig();
    let cancelled = 0;
    capture(
      () => {},
      () => {
        cancelled++;
      },
    );
    r.setBindings({ ...DEFAULT_PAD_BINDINGS, swapAB: true });
    r.press("BUTTON_B");
    expect(cancelled).toBe(0);
    r.press("BUTTON_A");
    expect(cancelled).toBe(1);
    expect(r.intents).toEqual([]);
  });
  it("cancels a provisional speech hold immediately when capture begins", () => {
    const r = rig();
    r.press("BUTTON_Y");
    expect(r.speech).toEqual(["start"]);
    const stop = capture(
      () => {},
      () => {},
    );
    expect(r.speech).toEqual(["start", "cancel"]);
    stop();
    r.fire();
    r.press("BUTTON_Y", "up");
    expect(r.speech).toEqual(["start", "cancel"]);
    expect(r.intents).toEqual([]);
  });
  it("stops active speech and cancels pending row menu when capture begins", () => {
    const r = rig();
    r.press("BUTTON_Y");
    r.fire();
    r.press("BUTTON_A");
    const stop = capture(
      () => {},
      () => {},
    );
    stop();
    r.fire();
    r.press("BUTTON_A", "up");
    r.press("BUTTON_Y", "up");
    expect(r.speech).toEqual(["start", "confirm", "stop"]);
    expect(r.intents).toEqual([]);
  });
  it("swallows the captured release and repeats even when onKey stops capture synchronously", () => {
    const r = rig();
    let stop = () => {};
    stop = capture(
      () => stop(),
      () => {},
    );
    r.press("BUTTON_Y");
    r.press("BUTTON_Y", "down", 1);
    r.fire();
    r.press("BUTTON_Y", "up");
    expect(r.intents).toEqual([]);
    expect(r.speech).toEqual([]);
    r.press("BUTTON_Y");
    r.press("BUTTON_Y", "up");
    expect(r.intents).toEqual([{ kind: "focus-input" }]);
    expect(r.speech).toEqual(["start", "cancel"]);
  });
  it("does not let stale capture cleanup stop a newer capture", () => {
    const r = rig();
    const keys: string[] = [];
    const stopOld = capture(
      () => keys.push("old"),
      () => {},
    );
    capture(
      (key) => keys.push(key),
      () => {},
    );
    stopOld();
    r.press("BUTTON_X");
    expect(keys).toEqual(["x"]);
    expect(r.intents).toEqual([]);
  });
  it("reads store bindings for normal dispatch at event time", () => {
    const r = rig();
    r.press("BUTTON_B");
    r.setBindings({ ...DEFAULT_PAD_BINDINGS, swapAB: true });
    r.press("BUTTON_B");
    r.press("BUTTON_B", "up");
    expect(r.intents).toEqual([{ kind: "none" }, { kind: "focus-activate" }]);
  });
});

describe("pad hydration gate", () => {
  it("drops all presses during delayed hydration and uses saved swapped approval keys afterwards", async () => {
    const pending = Promise.withResolvers<string | null>();
    const storage: StateStorage = {
      getItem: () => pending.promise,
      setItem() {},
      removeItem() {},
    };
    const store = createPadBindingStore(storage);
    const hydrated = store.persist.rehydrate();
    const r = rig({ store, context: { ...FREE, approvalVisible: true } });
    r.press("BUTTON_A");
    r.press("BUTTON_B");
    r.press("BUTTON_Y");
    r.fire();
    expect(r.intents).toEqual([]);
    expect(r.speech).toEqual([]);
    pending.resolve(
      JSON.stringify({
        state: { bindings: { ...DEFAULT_PAD_BINDINGS, swapAB: true } },
        version: 0,
      }),
    );
    await hydrated;
    expect(store.getState().hydrated).toBe(true);
    r.press("BUTTON_A", "up");
    r.press("BUTTON_B", "up");
    r.press("BUTTON_Y", "up");
    expect(r.intents).toEqual([]);
    r.press("BUTTON_A");
    r.press("BUTTON_B");
    expect(r.intents).toEqual([{ kind: "approval-deny" }, { kind: "approval-allow" }]);
    expect(r.speech).toEqual([]);
  });
  it("resumes default approval routing after hydration read failure without writing storage", async () => {
    const pending = Promise.withResolvers<string | null>();
    const writes: string[] = [];
    const storage: StateStorage = {
      getItem: () => pending.promise,
      setItem(_name, value) {
        writes.push(value);
      },
      removeItem() {},
    };
    const store = createPadBindingStore(storage);
    const hydrated = store.persist.rehydrate();
    const r = rig({ store, context: { ...FREE, approvalVisible: true } });
    r.press("BUTTON_A");
    expect(r.intents).toEqual([]);
    pending.reject(new Error("storage unavailable"));
    await hydrated;
    expect(store.getState().hydrated).toBe(true);
    expect(store.getState().bindings).toEqual(DEFAULT_PAD_BINDINGS);
    r.press("BUTTON_A", "up");
    r.press("BUTTON_A");
    r.press("BUTTON_B");
    expect(r.intents).toEqual([{ kind: "approval-allow" }, { kind: "approval-deny" }]);
    expect(writes).toEqual([]);
  });
});

describe("approval reminder priority", () => {
  it("dispatches approval reminder-next immediately on R1 even when R1 also holds push-to-talk", () => {
    const r = rig({ context: { ...FREE, approvalVisible: true, focusTrapActive: true } });
    r.setBindings({
      ...DEFAULT_PAD_BINDINGS,
      actions: { ...DEFAULT_PAD_BINDINGS.actions, "push-to-talk": "r1" },
    });
    r.press("BUTTON_R1");
    expect(r.intents).toEqual([{ kind: "reminder", delta: 1 }]);
    expect(r.speech).toEqual([]);
    r.fire();
    r.press("BUTTON_R1", "up");
    expect(r.intents.filter((intent) => intent.kind !== "none")).toEqual([
      { kind: "reminder", delta: 1 },
    ]);
    expect(r.speech).toEqual([]);
  });

  it("still holds default Y to talk while an approval card owns the screen", () => {
    const r = rig({ context: { ...FREE, approvalVisible: true, focusTrapActive: true } });
    r.press("BUTTON_Y");
    expect(r.speech).toEqual(["start"]);
    r.fire();
    r.press("BUTTON_Y", "up");
    expect(r.speech).toEqual(["start", "confirm", "stop"]);
    expect(r.intents).toEqual([]);
  });
});

describe("press snapshots across binding changes", () => {
  it("releases the original physical A after swapAB changes and cancels its row-menu timer", () => {
    const r = rig();
    r.press("BUTTON_A");
    r.setBindings({ ...DEFAULT_PAD_BINDINGS, swapAB: true });
    r.press("BUTTON_A", "up");
    expect(r.intents).toEqual([{ kind: "focus-activate" }]);
    expect(r.pendingCount).toBe(0);
    r.fire();
    expect(r.rowMenus).toBe(0);
    r.press("BUTTON_B");
    r.press("BUTTON_B", "up");
    expect(r.intents).toEqual([{ kind: "focus-activate" }, { kind: "focus-activate" }]);
    expect(r.pendingCount).toBe(0);
  });

  it("only releases a swapped logical A when that same physical B goes up", () => {
    const r = rig();
    r.setBindings({ ...DEFAULT_PAD_BINDINGS, swapAB: true });
    r.press("BUTTON_B");
    r.setBindings(DEFAULT_PAD_BINDINGS);
    r.press("BUTTON_A", "up");
    expect(r.intents.filter((intent) => intent.kind !== "none")).toEqual([]);
    expect(r.pendingCount).toBe(1);
    r.press("BUTTON_B", "up");
    expect(r.intents.filter((intent) => intent.kind !== "none")).toEqual([
      { kind: "focus-activate" },
    ]);
    expect(r.pendingCount).toBe(0);
    r.fire();
    expect(r.rowMenus).toBe(0);
  });

  it("resolves a speech-key tap using its DOWN binding after that press action is rebound", () => {
    const r = rig();
    r.press("BUTTON_Y");
    r.setBindings({
      ...DEFAULT_PAD_BINDINGS,
      actions: { ...DEFAULT_PAD_BINDINGS.actions, "focus-input": "r2", "workspace-next": "y" },
    });
    r.press("BUTTON_Y", "up");
    expect(r.intents).toEqual([{ kind: "focus-input" }]);
    expect(r.speech).toEqual(["start", "cancel"]);
    expect(r.pendingCount).toBe(0);
    r.fire();
    expect(r.speech).toEqual(["start", "cancel"]);
    r.press("BUTTON_Y");
    r.press("BUTTON_Y", "up");
    expect(r.intents).toEqual([{ kind: "focus-input" }, { kind: "workspace", delta: 1 }]);
  });

  it("keeps the held speech key until its own UP after push-to-talk moves to R1", () => {
    const r = rig();
    r.press("BUTTON_Y");
    r.setBindings({
      ...DEFAULT_PAD_BINDINGS,
      actions: { ...DEFAULT_PAD_BINDINGS.actions, "push-to-talk": "r1" },
    });
    r.press("BUTTON_R1", "up");
    expect(r.speech).toEqual(["start"]);
    expect(r.pendingCount).toBe(1);
    r.fire();
    expect(r.speech).toEqual(["start", "confirm"]);
    r.press("BUTTON_Y", "up");
    expect(r.speech).toEqual(["start", "confirm", "stop"]);
    expect(r.pendingCount).toBe(0);
    r.press("BUTTON_R1");
    r.press("BUTTON_R1", "up");
    expect(r.intents.filter((intent) => intent.kind !== "none")).toEqual([
      { kind: "reminder", delta: 1 },
    ]);
    expect(r.speech).toEqual(["start", "confirm", "stop", "start", "cancel"]);
  });

  it("keeps separate DOWN snapshots for overlapping row-menu and speech presses", () => {
    const r = rig();
    r.press("BUTTON_A");
    r.setBindings({ ...DEFAULT_PAD_BINDINGS, swapAB: true });
    r.press("BUTTON_Y");
    r.setBindings({
      ...DEFAULT_PAD_BINDINGS,
      swapAB: true,
      actions: { ...DEFAULT_PAD_BINDINGS.actions, "focus-input": "r2", "workspace-next": "y" },
    });
    r.press("BUTTON_A", "up");
    r.press("BUTTON_Y", "up");
    expect(r.intents).toEqual([{ kind: "focus-activate" }, { kind: "focus-input" }]);
    expect(r.pendingCount).toBe(0);
    r.fire();
    expect(r.rowMenus).toBe(0);
    expect(r.speech).toEqual(["start", "cancel"]);
  });
});

describe("hold release ownership", () => {
  it("cleans both holds on their matching UP even when the release carries a repeat count", () => {
    const r = rig();
    r.press("BUTTON_A");
    r.press("BUTTON_Y");
    r.press("BUTTON_A", "up", 1);
    r.press("BUTTON_Y", "up", 1);
    expect(r.intents).toEqual([{ kind: "focus-activate" }, { kind: "focus-input" }]);
    expect(r.pendingCount).toBe(0);
    r.fire();
    expect(r.rowMenus).toBe(0);
    expect(r.speech).toEqual(["start", "cancel"]);
  });
});
