import { describe, expect, it } from "vitest";
import { resolveThorKeyIntent, type ThorKeyContext } from "./key-table";
import {
  DEFAULT_PAD_BINDINGS,
  assignPadAction,
  type PadBindings,
  type PadActionId,
  type AssignableKey,
} from "./pad-bindings";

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
function rebind(
  action: PadActionId,
  key: AssignableKey,
  bindings = DEFAULT_PAD_BINDINGS,
): PadBindings {
  const result = assignPadAction(bindings, action, key);
  if (!result.ok) throw new Error(result.reason);
  return result.bindings;
}
function intent(keyName: string, bindings: PadBindings, context: Partial<ThorKeyContext> = {}) {
  return resolveThorKeyIntent(
    { ...FREE, ...context, keyName, action: "down", repeatCount: 0 },
    bindings,
  );
}

describe("configured key intents", () => {
  const swapped = { ...DEFAULT_PAD_BINDINGS, swapAB: true };
  it("follows swapped logical A/B for approval allow/deny with and without a focus trap (rule 3)", () => {
    for (const focusTrapActive of [false, true]) {
      const context = { approvalVisible: true, focusVisible: false, focusTrapActive };
      expect(intent("BUTTON_B", swapped, context)).toEqual({ kind: "approval-allow" });
      expect(intent("BUTTON_A", swapped, context)).toEqual({ kind: "approval-deny" });
    }
  });
  it("follows swapped B through keyboard, overlay, browser, conversation and more return layers (rule 3)", () => {
    expect(intent("BUTTON_A", swapped, { keyboardVisible: true })).toEqual({
      kind: "dismiss-keyboard",
    });
    expect(intent("BUTTON_A", swapped, { overlayVisible: true })).toEqual({
      kind: "dismiss-overlay",
    });
    expect(intent("BUTTON_A", swapped, { browserCanGoBack: true, conversationOpen: true })).toEqual(
      { kind: "browser-back" },
    );
    expect(intent("BUTTON_A", swapped, { conversationOpen: true })).toEqual({
      kind: "close-conversation",
    });
    expect(intent("BUTTON_A", swapped, { newWorkspaceOpen: true })).toEqual({
      kind: "close-conversation",
    });
    expect(intent("BUTTON_A", swapped, { moreSubpageOpen: true })).toEqual({
      kind: "close-more-subpage",
    });
    expect(intent("BUTTON_A", swapped)).toEqual({ kind: "none" });
    expect(intent("BUTTON_B", swapped)).toEqual({ kind: "focus-activate" });
  });
  it("follows swapped Enter/Escape while x/y and the dpad retain terminal meanings (rules 3, 6)", () => {
    const terminal = { serverId: "s", terminalId: "t" };
    const context = { terminal, terminalPassThrough: true };
    const bindings = rebind("send-to-top", "r1", swapped);
    for (const [keyName, key, ctrl] of [
      ["BUTTON_B", "Enter", false],
      ["BUTTON_A", "Escape", false],
      ["BUTTON_X", "Tab", false],
      ["BUTTON_Y", "c", true],
      ["DPAD_UP", "ArrowUp", false],
    ] as const) {
      expect(intent(keyName, bindings, context)).toEqual({
        kind: "terminal-key",
        target: terminal,
        input: { key, ctrl, shift: false, alt: false },
      });
    }
  });
  it("allows only the configured reminder keys alongside A/B on approval cards (rule 5)", () => {
    const bindings = rebind("reminder-next", "x", rebind("reminder-previous", "start"));
    for (const focusTrapActive of [false, true]) {
      const context = { approvalVisible: true, focusTrapActive };
      expect(intent("BUTTON_X", bindings, context)).toEqual({ kind: "reminder", delta: 1 });
      expect(intent("BUTTON_START", bindings, context)).toEqual({ kind: "reminder", delta: -1 });
      expect(intent("BUTTON_L1", bindings, context)).toEqual({ kind: "none" });
      expect(intent("BUTTON_R1", bindings, context)).toEqual({ kind: "none" });
    }
  });
  it("runs rebound ordinary actions and the mandatory toggle outside the terminal face keys (rule 6)", () => {
    const terminal = { serverId: "s", terminalId: "t" };
    const bindings = rebind("toggle-terminal-pass-through", "r1", rebind("focus-input", "l2"));
    const context = { terminal, terminalPassThrough: true };
    expect(intent("BUTTON_R1", bindings, context)).toEqual({
      kind: "toggle-terminal-pass-through",
    });
    expect(intent("BUTTON_THUMBL", bindings, context)).toEqual({ kind: "reminder", delta: 1 });
    expect(intent("BUTTON_L2", bindings, context)).toEqual({ kind: "focus-input" });
    expect(intent("BUTTON_R1", bindings, { terminal })).toEqual({
      kind: "toggle-terminal-pass-through",
    });
    expect(intent("BUTTON_R1", bindings)).toEqual({ kind: "none" });
  });
});
