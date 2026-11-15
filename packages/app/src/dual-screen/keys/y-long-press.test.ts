import { describe, expect, it, vi } from "vitest";
import type { GamepadKeyEvent } from "../native-contract";
import { resolveThorKeyIntent, type ThorKeyContext } from "./key-table";
import { createYHold, Y_HOLD_MS } from "./y-long-press";

/**
 * Y is one key with two jobs (P2-16, moved from X by P2-33): a tap is the key table's focus-input, a
 * hold is push-to-talk. The timer is injected so a test can hold the key as long as it likes.
 */
const FREE_SCREEN: ThorKeyContext = {
  keyboardVisible: false,
  approvalVisible: false,
  overlayVisible: false,
  conversationOpen: false,
  moreSubpageOpen: false,
  bottomTab: "input",
  browserCanGoBack: false,
  terminal: null,
  terminalPassThrough: false,
  focusVisible: false,
  focusOpenOnTop: false,
  focusTrapActive: false,
  readReminderCount: () => 0,
};

function createRig(context: () => ThorKeyContext = () => FREE_SCREEN) {
  const pending: Array<() => void> = [];
  const scheduled: number[] = [];
  const speech = {
    start: vi.fn(() => true),
    confirm: vi.fn(),
    cancel: vi.fn(),
    stop: vi.fn(),
  };
  const hold = createYHold({
    speech,
    readContext: context,
    schedule: (run, delayMs) => {
      scheduled.push(delayMs);
      pending.push(run);
      return () => {
        const index = pending.indexOf(run);
        if (index >= 0) pending.splice(index, 1);
      };
    },
  });
  const fire = () => {
    const due = [...pending];
    pending.length = 0;
    due.forEach((run) => run());
  };
  return { hold, speech, fire, scheduled, pending };
}

function key(action: "down" | "up", keyName = "BUTTON_Y", repeatCount = 0): GamepadKeyEvent {
  return {
    keyCode: 0,
    keyName,
    action,
    repeatCount,
    window: "bottom",
    deviceName: "gamepad",
    synthetic: false,
  };
}

describe("Y held is push-to-talk", () => {
  it("starts provisionally on down, cancels before 350ms, and keeps the tap action", () => {
    const rig = createRig();
    expect(rig.hold.handle(key("down")).kind).toBe("consume");
    expect(rig.speech.start).toHaveBeenCalledTimes(1);
    expect(rig.scheduled).toStrictEqual([Y_HOLD_MS]);
    expect(rig.hold.handle(key("up")).kind).toBe("tap");
    expect(rig.speech.cancel).toHaveBeenCalledTimes(1);
    expect(rig.speech.confirm).not.toHaveBeenCalled();
    expect(rig.speech.stop).not.toHaveBeenCalled();
    expect(rig.pending).toHaveLength(0);
  });

  it("confirms the provisional session after 350ms and stops cleanly on release", () => {
    const rig = createRig();
    rig.hold.handle(key("down"));
    expect(rig.scheduled).toStrictEqual([Y_HOLD_MS]);
    expect(rig.speech.start).toHaveBeenCalledTimes(1);
    expect(rig.speech.confirm).not.toHaveBeenCalled();
    rig.fire();
    expect(rig.speech.start).toHaveBeenCalledTimes(1);
    expect(rig.speech.confirm).toHaveBeenCalledTimes(1);
    expect(rig.hold.handle(key("up")).kind).toBe("consume");
    expect(rig.speech.stop).toHaveBeenCalledTimes(1);
    expect(rig.speech.cancel).not.toHaveBeenCalled();
  });

  it("owns the repeat events of the same press", () => {
    const rig = createRig();
    rig.hold.handle(key("down"));
    expect(rig.hold.handle(key("down", "BUTTON_Y", 3)).kind).toBe("consume");
    expect(rig.scheduled).toHaveLength(1);
    expect(rig.speech.start).toHaveBeenCalledTimes(1);
  });

  it("leaves every other key to the key table", () => {
    const rig = createRig();
    expect(rig.hold.handle(key("down", "BUTTON_A")).kind).toBe("pass");
    expect(rig.hold.handle(key("up", "DPAD_UP")).kind).toBe("pass");
  });

  it("holds Y to talk while a question card is on the lower screen", () => {
    const rig = createRig(() => ({ ...FREE_SCREEN, approvalVisible: true }));
    expect(rig.hold.handle(key("down")).kind).toBe("consume");
    expect(rig.speech.start).toHaveBeenCalledTimes(1);
    rig.fire();
    expect(rig.speech.confirm).toHaveBeenCalledTimes(1);
    expect(rig.hold.handle(key("up")).kind).toBe("consume");
    expect(rig.speech.stop).toHaveBeenCalledTimes(1);
  });

  it("passes the press through while a popup is on either screen", () => {
    const rig = createRig(() => ({ ...FREE_SCREEN, overlayVisible: true }));
    expect(rig.hold.handle(key("down")).kind).toBe("pass");
    expect(rig.hold.handle(key("up")).kind).toBe("pass");
    expect(rig.speech.start).not.toHaveBeenCalled();
  });

  it("passes the press through while a card holds the focus cursor", () => {
    const rig = createRig(() => ({ ...FREE_SCREEN, focusTrapActive: true }));
    expect(rig.hold.handle(key("down")).kind).toBe("pass");
    expect(rig.speech.start).not.toHaveBeenCalled();
  });

  it("sends the terminal's Ctrl+C on the press itself while a terminal takes the face buttons", () => {
    // P2-33: with the pass-through switch on and a terminal behind the editor, Y is the terminal's
    // Ctrl+C. Holding it must interrupt the running command there, not start listening: nothing is
    // armed, and the press reaches the key table on the way down.
    const terminal = { serverId: "srv_1", terminalId: "term_1" };
    const context = { ...FREE_SCREEN, terminal, terminalPassThrough: true };
    const rig = createRig(() => context);
    const press = key("down");

    expect(rig.hold.handle(press).kind).toBe("pass");
    expect(rig.scheduled).toStrictEqual([]);
    expect(rig.speech.start).not.toHaveBeenCalled();
    expect(resolveThorKeyIntent({ ...press, ...context })).toEqual({
      kind: "terminal-key",
      target: terminal,
      input: { key: "c", ctrl: true, shift: false, alt: false },
    });
  });

  it("still talks when the pass-through switch is on but no terminal is typed into", () => {
    // The switch's default is on and it only means anything while a terminal is the editor's target.
    const rig = createRig(() => ({ ...FREE_SCREEN, terminalPassThrough: true }));
    expect(rig.hold.handle(key("down")).kind).toBe("consume");
    expect(rig.scheduled).toStrictEqual([Y_HOLD_MS]);
  });

  it("cancels the provisional session and falls back to tap when a card appears while held", () => {
    let context = FREE_SCREEN;
    const rig = createRig(() => context);
    expect(rig.hold.handle(key("down")).kind).toBe("consume");
    expect(rig.speech.start).toHaveBeenCalledTimes(1);
    context = { ...FREE_SCREEN, overlayVisible: true };
    rig.fire();
    expect(rig.speech.cancel).toHaveBeenCalledTimes(1);
    expect(rig.speech.confirm).not.toHaveBeenCalled();
    // The press was already the hold's, so letting go runs the tap the card would have swallowed.
    expect(rig.hold.handle(key("up")).kind).toBe("tap");
    expect(rig.speech.stop).not.toHaveBeenCalled();
  });

  it("becomes a tap when there is no box to talk into", () => {
    const rig = createRig();
    rig.speech.start.mockReturnValue(false);
    expect(rig.hold.handle(key("down")).kind).toBe("consume");
    expect(rig.scheduled).toStrictEqual([]);
    expect(rig.hold.handle(key("up")).kind).toBe("tap");
    expect(rig.speech.confirm).not.toHaveBeenCalled();
    expect(rig.speech.cancel).not.toHaveBeenCalled();
    expect(rig.speech.stop).not.toHaveBeenCalled();
  });

  it("cancels a provisional hold when the host goes away before 350ms", () => {
    const rig = createRig();
    rig.hold.handle(key("down"));
    rig.hold.dispose();
    expect(rig.pending).toHaveLength(0);
    expect(rig.speech.cancel).toHaveBeenCalledTimes(1);
    expect(rig.speech.stop).not.toHaveBeenCalled();
  });

  it("stops a running session when the host goes away", () => {
    const rig = createRig();
    rig.hold.handle(key("down"));
    rig.fire();
    rig.hold.dispose();
    expect(rig.speech.stop).toHaveBeenCalledTimes(1);
    expect(rig.speech.cancel).not.toHaveBeenCalled();
  });
});
