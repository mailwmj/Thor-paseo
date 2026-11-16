import { afterEach, describe, expect, it } from "vitest";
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
function rig() {
  let bindings: PadBindings = DEFAULT_PAD_BINDINGS;
  const intents: ThorKeyIntent[] = [];
  const speech: string[] = [];
  const pending = new Set<() => void>();
  const router = createPadKeyRouter({
    readBindings: () => bindings,
    readContext: () => FREE,
    onIntent(intent) {
      intents.push(intent);
    },
    openFocusedRowMenu() {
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
