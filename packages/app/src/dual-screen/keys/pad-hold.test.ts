import { describe, expect, it } from "vitest";
import type { GamepadKeyEvent } from "../native-contract";
import { createYHold, type YHoldSpeech } from "./y-long-press";
import { createAHold } from "./a-long-press";
import { resolveThorKeyIntent, type ThorKeyContext } from "./key-table";
import { DEFAULT_PAD_BINDINGS, assignPadAction, type PadBindings } from "./pad-bindings";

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
function key(keyName: string, action: "down" | "up" = "down"): GamepadKeyEvent {
  return {
    keyCode: 0,
    keyName,
    action,
    repeatCount: 0,
    window: "bottom",
    deviceName: "pad",
    synthetic: false,
  };
}
function rig(context: ThorKeyContext = FREE) {
  const assigned = assignPadAction(DEFAULT_PAD_BINDINGS, "push-to-talk", "r1");
  if (!assigned.ok) throw new Error(assigned.reason);
  let bindings = assigned.bindings;
  const calls: string[] = [];
  const speech: YHoldSpeech = {
    start() {
      calls.push("start");
      return true;
    },
    confirm() {
      calls.push("confirm");
    },
    cancel() {
      calls.push("cancel");
    },
    stop() {
      calls.push("stop");
    },
  };
  const pending = new Set<() => void>();
  const hold = createYHold({
    speech,
    readContext: () => context,
    readBindings: () => bindings,
    schedule(run) {
      pending.add(run);
      return () => {
        pending.delete(run);
      };
    },
  });
  return {
    hold,
    calls,
    bindings,
    changeBindings(next: PadBindings) {
      bindings = next;
    },
    fire() {
      const due = [...pending];
      pending.clear();
      due.forEach((run) => run());
    },
  };
}

describe("configured holds", () => {
  it("holds R1 to talk and stops on release after rebinding push-to-talk (rule 4)", () => {
    const r = rig();
    expect(r.hold.handle(key("BUTTON_R1"))).toEqual({ kind: "consume" });
    expect(r.calls).toEqual(["start"]);
    r.fire();
    expect(r.hold.handle(key("BUTTON_R1", "up"))).toEqual({ kind: "consume" });
    expect(r.calls).toEqual(["start", "confirm", "stop"]);
  });
  it("keeps R1 short press as reminder-next and lets unheld Y focus immediately (rule 4)", () => {
    const r = rig();
    expect(r.hold.handle(key("BUTTON_Y"))).toEqual({ kind: "pass" });
    expect(resolveThorKeyIntent({ ...FREE, ...key("BUTTON_Y") }, r.bindings)).toEqual({
      kind: "focus-input",
    });
    expect(r.calls).toEqual([]);
    expect(r.hold.handle(key("BUTTON_R1"))).toEqual({ kind: "consume" });
    expect(r.hold.handle(key("BUTTON_R1", "up"))).toEqual({ kind: "tap", bindings: r.bindings });
    expect(resolveThorKeyIntent({ ...FREE, ...key("BUTTON_R1") }, r.bindings)).toEqual({
      kind: "reminder",
      delta: 1,
    });
    expect(r.calls).toEqual(["start", "cancel"]);
  });
  it("reads bindings on down and retains ownership until up if settings change mid-hold (rule 4)", () => {
    const r = rig();
    r.hold.handle(key("BUTTON_R1"));
    r.changeBindings(DEFAULT_PAD_BINDINGS);
    expect(r.hold.handle(key("BUTTON_Y"))).toEqual({ kind: "pass" });
    r.fire();
    expect(r.hold.handle(key("BUTTON_R1", "up"))).toEqual({ kind: "consume" });
    expect(r.calls).toEqual(["start", "confirm", "stop"]);
    expect(r.hold.handle(key("BUTTON_Y"))).toEqual({ kind: "consume" });
    r.hold.dispose();
  });
  it("blocks rebound speech in overlays, traps and terminal pass-through (rules 4, 6)", () => {
    for (const context of [
      { ...FREE, overlayVisible: true },
      { ...FREE, focusTrapActive: true },
      { ...FREE, terminal: { serverId: "s", terminalId: "t" }, terminalPassThrough: true },
    ]) {
      const r = rig(context);
      expect(r.hold.handle(key("BUTTON_R1"))).toEqual({ kind: "pass" });
      r.fire();
      expect(r.calls).toEqual([]);
    }
  });
  it("opens the row menu using swapped logical A (rule 3)", () => {
    const pending = new Set<() => void>();
    let opened = 0;
    const hold = createAHold({
      readBindings: () => ({ ...DEFAULT_PAD_BINDINGS, swapAB: true }),
      readContext: () => FREE,
      openFocusedRowMenu() {
        opened++;
        return true;
      },
      schedule(run) {
        pending.add(run);
        return () => {
          pending.delete(run);
        };
      },
    });
    expect(hold.handle(key("BUTTON_A"))).toEqual({ kind: "pass" });
    expect(hold.handle(key("BUTTON_B"))).toEqual({ kind: "consume" });
    for (const run of pending) run();
    expect(opened).toBe(1);
    expect(hold.handle(key("BUTTON_B", "up"))).toEqual({ kind: "consume" });
    hold.dispose();
  });
});
