import { describe, expect, it } from "vitest";
import {
  THOR_KEY_TABLE,
  findThorKeyId,
  resolveThorKeyIntent,
  type ThorKeyContext,
  type ThorKeyIntent,
  type ThorKeyPress,
} from "./key-table";

const FREE: ThorKeyContext = {
  keyboardVisible: false,
  approvalVisible: false,
  overlayVisible: false,
  conversationOpen: false,
  moreSubpageOpen: false,
};

function press(keyName: string, context: Partial<ThorKeyContext> = {}): ThorKeyIntent | null {
  const event: ThorKeyPress = {
    ...FREE,
    ...context,
    keyName,
    action: "down",
    repeatCount: 0,
  };
  return resolveThorKeyIntent(event);
}

describe("gamepad key table", () => {
  it("lists every key P2-13 binds, once each", () => {
    const ids = THOR_KEY_TABLE.map((binding) => binding.id);
    const names = THOR_KEY_TABLE.map((binding) => binding.keyName);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(names).size).toBe(names.length);
    expect(ids.sort()).toEqual(["a", "b", "l1", "l2", "r1", "r2", "select", "start", "x", "y"]);
  });

  it("resolves native key names and ignores controls the card does not use", () => {
    expect(findThorKeyId("BUTTON_L1")).toBe("l1");
    expect(findThorKeyId("BUTTON_SELECT")).toBe("select");
    expect(findThorKeyId("DPAD_UP")).toBeNull();
    expect(press("DPAD_UP")).toBeNull();
  });
});

describe("a free screen", () => {
  it("switches the upper tab with L1 / R1", () => {
    expect(press("BUTTON_L1")).toEqual({ kind: "top-tab", delta: -1 });
    expect(press("BUTTON_R1")).toEqual({ kind: "top-tab", delta: 1 });
  });

  it("switches the workspace with L2 / R2", () => {
    expect(press("BUTTON_L2")).toEqual({ kind: "workspace", delta: -1 });
    expect(press("BUTTON_R2")).toEqual({ kind: "workspace", delta: 1 });
  });

  it("returns to the previous upper tab with Select", () => {
    expect(press("BUTTON_SELECT")).toEqual({ kind: "previous-top-tab" });
  });

  it("opens the new-agent draft with Start, the same draft the lower + opens", () => {
    expect(press("BUTTON_START")).toEqual({ kind: "new-agent" });
  });

  it("focuses the lower input with X", () => {
    expect(press("BUTTON_X")).toEqual({ kind: "focus-input" });
  });

  it("returns the lower screen to input with Y", () => {
    expect(press("BUTTON_Y")).toEqual({ kind: "back-to-input" });
  });

  it("has nothing for A to confirm", () => {
    expect(press("BUTTON_A")).toEqual({ kind: "none" });
  });

  it("acts once per press: a key up or a repeat does nothing", () => {
    const base = { ...FREE, keyName: "BUTTON_R1", repeatCount: 0 };
    expect(resolveThorKeyIntent({ ...base, action: "up" })).toEqual({ kind: "none" });
    expect(resolveThorKeyIntent({ ...base, action: "down", repeatCount: 3 })).toEqual({
      kind: "none",
    });
    expect(
      resolveThorKeyIntent({
        ...base,
        action: "up",
        repeatCount: 0,
        approvalVisible: true,
        keyName: "BUTTON_A",
      }),
    ).toEqual({ kind: "none" });
  });
});

describe("an approval card on the lower screen", () => {
  const approval = { approvalVisible: true };

  it("answers with A and B", () => {
    expect(press("BUTTON_A", approval)).toEqual({ kind: "approval-allow" });
    expect(press("BUTTON_B", approval)).toEqual({ kind: "approval-deny" });
  });

  it("denies with B even while the keyboard is up", () => {
    expect(press("BUTTON_B", { ...approval, keyboardVisible: true })).toEqual({
      kind: "approval-deny",
    });
  });

  it("keeps every other key from moving the upper screen", () => {
    for (const key of [
      "BUTTON_L1",
      "BUTTON_R1",
      "BUTTON_L2",
      "BUTTON_R2",
      "BUTTON_SELECT",
      "BUTTON_START",
      "BUTTON_X",
      "BUTTON_Y",
    ]) {
      expect(press(key, approval)).toEqual({ kind: "none" });
    }
  });

  it("outranks an overlay that is still animating away", () => {
    expect(press("BUTTON_A", { ...approval, overlayVisible: true })).toEqual({
      kind: "approval-allow",
    });
  });
});

describe("an overlay on the lower screen", () => {
  const overlay = { overlayVisible: true };

  it("swallows the navigation keys", () => {
    for (const key of [
      "BUTTON_L1",
      "BUTTON_R1",
      "BUTTON_L2",
      "BUTTON_R2",
      "BUTTON_SELECT",
      "BUTTON_START",
      "BUTTON_X",
      "BUTTON_Y",
    ]) {
      expect(press(key, overlay)).toEqual({ kind: "none" });
    }
  });

  it("closes the keyboard before the overlay with B", () => {
    expect(press("BUTTON_B", { ...overlay, keyboardVisible: true })).toEqual({
      kind: "dismiss-keyboard",
    });
    expect(press("BUTTON_B", overlay)).toEqual({ kind: "dismiss-overlay" });
  });
});

describe("B walks back one layer at a time and never leaves the app", () => {
  it("dismisses the keyboard first, then the overlay, then the page", () => {
    expect(press("BUTTON_B", { keyboardVisible: true, conversationOpen: true })).toEqual({
      kind: "dismiss-keyboard",
    });
    expect(press("BUTTON_B", { overlayVisible: true, conversationOpen: true })).toEqual({
      kind: "dismiss-overlay",
    });
    expect(
      press("BUTTON_B", { conversationOpen: true, moreSubpageOpen: true, keyboardVisible: false }),
    ).toEqual({ kind: "close-conversation" });
    expect(press("BUTTON_B", { conversationOpen: true })).toEqual({ kind: "close-conversation" });
    expect(press("BUTTON_B", { moreSubpageOpen: true })).toEqual({ kind: "close-more-subpage" });
    expect(press("BUTTON_B")).toEqual({ kind: "none" });
  });

  it("has no intent that exits: every state B can be in is a dismissal", () => {
    // One state per combination of the five facts the lower screen can report.
    const states: ThorKeyContext[] = Array.from({ length: 32 }, (_unused, index) => ({
      keyboardVisible: (index & 1) !== 0,
      approvalVisible: (index & 2) !== 0,
      overlayVisible: (index & 4) !== 0,
      conversationOpen: (index & 8) !== 0,
      moreSubpageOpen: (index & 16) !== 0,
    }));
    const allowed = new Set([
      "none",
      "dismiss-keyboard",
      "dismiss-overlay",
      "close-conversation",
      "close-more-subpage",
      "approval-deny",
    ]);
    for (const context of states) {
      const intent = press("BUTTON_B", context);
      expect(intent).not.toBeNull();
      expect(allowed.has(intent!.kind)).toBe(true);
    }
  });
});
