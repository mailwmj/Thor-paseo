import { describe, expect, it, vi } from "vitest";
import type { GamepadKeyEvent } from "../native-contract";
import { ROW_MENU_HOLD_MS } from "../console/row-menu";
import type { ThorKeyContext } from "./key-table";
import { createAHold } from "./a-long-press";

/**
 * A is one key with two jobs (ux-11 C): a tap activates the row the cursor is on, a hold opens that
 * row's menu. The timer is injected so a test can hold the key as long as it likes.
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
  focusVisible: true,
  focusOpenOnTop: false,
  focusTrapActive: false,
  readReminderCount: () => 0,
};

function createRig(options: { hasMenu?: boolean; context?: () => ThorKeyContext } = {}) {
  const pending: (() => void)[] = [];
  const scheduled: number[] = [];
  const openFocusedRowMenu = vi.fn(() => options.hasMenu ?? true);
  let context = options.context ?? (() => FREE_SCREEN);
  const hold = createAHold({
    openFocusedRowMenu,
    readContext: () => context(),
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
  return {
    hold,
    openFocusedRowMenu,
    fire,
    scheduled,
    pending,
    setContext: (next: ThorKeyContext) => {
      context = () => next;
    },
  };
}

function key(action: "down" | "up", keyName = "BUTTON_A", repeatCount = 0): GamepadKeyEvent {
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

describe("A held is the row's menu", () => {
  it("a tap stays the key table's press", () => {
    const rig = createRig();
    expect(rig.hold.handle(key("down")).kind).toBe("consume");
    expect(rig.hold.handle(key("up")).kind).toBe("tap");
    expect(rig.openFocusedRowMenu).not.toHaveBeenCalled();
  });

  it("opens the row menu once the hold is long enough and swallows the release", () => {
    const rig = createRig();
    rig.hold.handle(key("down"));
    expect(rig.scheduled).toStrictEqual([ROW_MENU_HOLD_MS]);
    expect(rig.openFocusedRowMenu).not.toHaveBeenCalled();
    rig.fire();
    expect(rig.openFocusedRowMenu).toHaveBeenCalledTimes(1);
    expect(rig.hold.handle(key("up")).kind).toBe("consume");
  });

  it("becomes a tap when the cursor is on a row with no menu", () => {
    const rig = createRig({ hasMenu: false });
    rig.hold.handle(key("down"));
    rig.fire();
    expect(rig.openFocusedRowMenu).toHaveBeenCalledTimes(1);
    expect(rig.hold.handle(key("up")).kind).toBe("tap");
  });

  it("owns the repeat events of the same press", () => {
    const rig = createRig();
    rig.hold.handle(key("down"));
    expect(rig.hold.handle(key("down", "BUTTON_A", 3)).kind).toBe("consume");
    expect(rig.scheduled).toHaveLength(1);
  });

  it("leaves every other key to the key table", () => {
    const rig = createRig();
    expect(rig.hold.handle(key("down", "BUTTON_X")).kind).toBe("pass");
    expect(rig.hold.handle(key("up", "DPAD_UP")).kind).toBe("pass");
  });

  it("passes the press straight through while a menu is already open", () => {
    const rig = createRig({ context: () => ({ ...FREE_SCREEN, overlayVisible: true }) });
    expect(rig.hold.handle(key("down")).kind).toBe("pass");
    expect(rig.scheduled).toStrictEqual([]);
    expect(rig.hold.handle(key("up")).kind).toBe("pass");
    expect(rig.openFocusedRowMenu).not.toHaveBeenCalled();
  });

  it("passes the press through while an approval card or a sheet holds the cursor", () => {
    for (const context of [
      { ...FREE_SCREEN, approvalVisible: true },
      { ...FREE_SCREEN, focusTrapActive: true },
    ]) {
      const rig = createRig({ context: () => context });
      expect(rig.hold.handle(key("down")).kind).toBe("pass");
      expect(rig.openFocusedRowMenu).not.toHaveBeenCalled();
    }
  });

  it("passes the press through while a terminal is taking the face buttons", () => {
    const rig = createRig({
      context: () => ({
        ...FREE_SCREEN,
        terminal: { serverId: "srv-1", terminalId: "term-1" },
        terminalPassThrough: true,
      }),
    });
    expect(rig.hold.handle(key("down")).kind).toBe("pass");
    expect(rig.scheduled).toStrictEqual([]);
  });

  it("still opens a row's menu when the pass-through switch is on but no terminal is typed into", () => {
    // The switch's default is "on" and it only means anything while the editor talks to a terminal.
    const rig = createRig();
    expect(rig.hold.handle(key("down")).kind).toBe("consume");
    expect(rig.scheduled).toStrictEqual([ROW_MENU_HOLD_MS]);
  });

  it("leaves A alone when the cursor is not showing", () => {
    const rig = createRig({ context: () => ({ ...FREE_SCREEN, focusVisible: false }) });
    expect(rig.hold.handle(key("down")).kind).toBe("pass");
    expect(rig.scheduled).toStrictEqual([]);
  });

  it("does not open a menu when one appears while the key is already held", () => {
    const rig = createRig();
    expect(rig.hold.handle(key("down")).kind).toBe("consume");
    rig.setContext({ ...FREE_SCREEN, overlayVisible: true });
    rig.fire();
    expect(rig.openFocusedRowMenu).not.toHaveBeenCalled();
    // The press was already the hold's, so letting go runs the tap the menu would have swallowed.
    expect(rig.hold.handle(key("up")).kind).toBe("tap");
  });

  it("drops a pending hold when the host goes away", () => {
    const rig = createRig();
    rig.hold.handle(key("down"));
    rig.hold.dispose();
    expect(rig.pending).toHaveLength(0);
    expect(rig.hold.handle(key("up")).kind).toBe("pass");
  });
});
