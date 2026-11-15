import { describe, expect, it, vi } from "vitest";
import {
  THOR_KEY_TABLE,
  canScrollLowerScreen,
  canScrollUpperScreen,
  canStepLowerTab,
  findThorKeyId,
  stickFlickIntent,
  resolveThorKeyIntent,
  type ThorKeyContext,
  type ThorKeyIntent,
  type ThorKeyPress,
} from "./key-table";

const TERMINAL = { serverId: "srv_1", terminalId: "term_1" };

const FREE: ThorKeyContext = {
  keyboardVisible: false,
  focusTrapActive: false,
  approvalVisible: false,
  overlayVisible: false,
  conversationOpen: false,
  moreSubpageOpen: false,
  bottomTab: "input",
  terminal: null,
  terminalPassThrough: true,
  focusVisible: false,
  focusOpenOnTop: false,
  browserCanGoBack: false,
  readReminderCount: () => 0,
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
  it("lists every key the cards bind, once each", () => {
    const ids = THOR_KEY_TABLE.map((binding) => binding.id);
    const names = THOR_KEY_TABLE.map((binding) => binding.keyName);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(names).size).toBe(names.length);
    expect(ids.sort()).toEqual([
      "a",
      "b",
      "dpad-down",
      "dpad-left",
      "dpad-right",
      "dpad-up",
      "l1",
      "l2",
      "l3",
      "r1",
      "r2",
      "r3",
      "select",
      "start",
      "x",
      "y",
    ]);
  });

  it("resolves native key names and ignores controls the cards do not use", () => {
    expect(findThorKeyId("BUTTON_L1")).toBe("l1");
    expect(findThorKeyId("BUTTON_L3")).toBeNull();
    expect(findThorKeyId("BUTTON_THUMBL")).toBe("l3");
    expect(findThorKeyId("BUTTON_THUMBR")).toBe("r3");
    expect(findThorKeyId("BUTTON_SELECT")).toBe("select");
    expect(findThorKeyId("DPAD_UP")).toBe("dpad-up");
    expect(findThorKeyId("BUTTON_MODE")).toBeNull();
    // The cross drives the lower screen's own focus cursor, so it is never left to the system.
    expect(press("DPAD_UP")).toEqual({ kind: "focus-move", direction: "up" });
  });
});

describe("a free screen", () => {
  // THOR(p2-34b): shoulder buttons (L1/R1) are easier to press than triggers, so pending
  // conversations moved to L1/R1 and workspace switching moved to L2/R2.
  it("switches the workspace with L2 / R2 (THOR(p2-34b))", () => {
    expect(press("BUTTON_L2")).toEqual({ kind: "workspace", delta: -1 });
    expect(press("BUTTON_R2")).toEqual({ kind: "workspace", delta: 1 });
  });

  it("steps through the agents that need a person with L1 / R1 (THOR(p2-34b))", () => {
    expect(press("BUTTON_L1", { readReminderCount: () => 2 })).toEqual({
      kind: "reminder",
      delta: -1,
    });
    expect(press("BUTTON_R1", { readReminderCount: () => 2 })).toEqual({
      kind: "reminder",
      delta: 1,
    });
    // One reminder is enough: the step wraps onto itself, which is the list's own answer.
    expect(press("BUTTON_R1", { readReminderCount: () => 1 })).toEqual({
      kind: "reminder",
      delta: 1,
    });
  });

  it("does nothing with L1 / R1 when no agent needs a person", () => {
    expect(press("BUTTON_L1", { readReminderCount: () => 0 })).toEqual({ kind: "none" });
    expect(press("BUTTON_R1", { readReminderCount: () => 0 })).toEqual({ kind: "none" });
  });

  // THOR(p2-33b review, p2-34b): every reading of a held stick asks for this context, so the
  // reminder list is counted only by the shoulder branches that walk it and by nothing else.
  it("counts the reminders only for a shoulder button that asks", () => {
    const readReminderCount = vi.fn(() => 2);
    press("BUTTON_A", { readReminderCount });
    press("BUTTON_DPAD_DOWN", { readReminderCount });
    press("BUTTON_R2", { readReminderCount });
    expect(readReminderCount).not.toHaveBeenCalled();

    press("BUTTON_R1", { readReminderCount });
    expect(readReminderCount).toHaveBeenCalledTimes(1);
  });

  it("returns to the previous upper tab with Select", () => {
    expect(press("BUTTON_SELECT")).toEqual({ kind: "previous-top-tab" });
  });

  it("opens the new-agent draft with Start, the same draft the lower + opens", () => {
    expect(press("BUTTON_START")).toEqual({ kind: "new-agent" });
  });

  it("focuses the lower input with Y", () => {
    expect(press("BUTTON_Y")).toEqual({ kind: "focus-input" });
    // Anywhere on a free screen, cursor or not: the composer is what Y is for.
    expect(press("BUTTON_Y", { focusVisible: true })).toEqual({ kind: "focus-input" });
    expect(press("BUTTON_Y", { focusVisible: true, focusOpenOnTop: true })).toEqual({
      kind: "focus-input",
    });
  });

  it("sends nothing to the upper screen with X when the lower screen holds nothing to send", () => {
    expect(press("BUTTON_X")).toEqual({ kind: "none" });
    // A cursor is not enough: the row has to carry the action. The ring being hidden is the same
    // answer A gives — the cursor has to be showing for a press to reach the row.
    expect(press("BUTTON_X", { focusVisible: true })).toEqual({ kind: "none" });
    expect(press("BUTTON_X", { focusOpenOnTop: true })).toEqual({ kind: "none" });
  });

  it("sends the focused row to the upper screen with X, the action its menu carries", () => {
    expect(press("BUTTON_X", { focusVisible: true, focusOpenOnTop: true })).toEqual({
      kind: "send-to-top",
      source: "focused-row",
    });
  });

  it("sends the agent the conversation page shows to the upper screen with X", () => {
    expect(press("BUTTON_X", { conversationOpen: true })).toEqual({
      kind: "send-to-top",
      source: "conversation",
    });
    // The row under the cursor wins: it is the one the press is looking at.
    expect(
      press("BUTTON_X", { conversationOpen: true, focusVisible: true, focusOpenOnTop: true }),
    ).toEqual({ kind: "send-to-top", source: "focused-row" });
  });

  it("has nothing for A to confirm until the cursor is on something", () => {
    expect(press("BUTTON_A")).toEqual({ kind: "none" });
    expect(press("BUTTON_A", { focusVisible: true })).toEqual({ kind: "focus-activate" });
  });

  it("moves its focus cursor with the cross's up and down", () => {
    expect(press("DPAD_UP")).toEqual({ kind: "focus-move", direction: "up" });
    expect(press("DPAD_DOWN")).toEqual({ kind: "focus-move", direction: "down" });
  });

  it("switches tabs from the tab bar and ordinary list content", () => {
    expect(press("DPAD_LEFT", { focusGroup: "tabbar", bottomTab: "input" })).toEqual({
      kind: "bottom-tab",
      tab: "more",
      focus: "tabbar",
    });
    expect(press("DPAD_RIGHT", { focusGroup: "content", bottomTab: "projects" })).toEqual({
      kind: "bottom-tab",
      tab: "status",
      focus: "content",
    });
  });

  it("leaves project rows and nested pages' horizontal movement to the page", () => {
    expect(
      press("DPAD_RIGHT", {
        focusGroup: "content",
        focusedId: "console-projects:project-row:project-1",
        bottomTab: "projects",
      }),
    ).toEqual({ kind: "focus-move", direction: "right" });
    expect(press("DPAD_LEFT", { focusGroup: "content", moreSubpageOpen: true })).toEqual({
      kind: "focus-move",
      direction: "left",
    });
    expect(press("DPAD_RIGHT", { focusGroup: "content", conversationOpen: true })).toEqual({
      kind: "focus-move",
      direction: "right",
    });
  });

  it("goes back to the input page with R3, from whichever tab is showing", () => {
    expect(press("BUTTON_THUMBR")).toEqual({ kind: "bottom-tab", tab: "input" });
    expect(press("BUTTON_THUMBR", { bottomTab: "more" })).toEqual({
      kind: "bottom-tab",
      tab: "input",
    });
  });

  it("keeps the cross out of the cursor wherever the lower screen is not free", () => {
    // Typing: the cross is the editor's.
    expect(press("DPAD_LEFT", { keyboardVisible: true })).toBeNull();
    expect(press("DPAD_RIGHT", { keyboardVisible: true })).toBeNull();
    // A card or a sheet holding the cross: the cross moves inside it.
    expect(press("DPAD_RIGHT", { focusTrapActive: true })).toEqual({
      kind: "focus-move",
      direction: "right",
    });
    expect(press("DPAD_LEFT", { approvalVisible: true, focusTrapActive: true })).toEqual({
      kind: "focus-move",
      direction: "left",
    });
    // A menu on top: nothing navigates behind it.
    expect(press("DPAD_RIGHT", { overlayVisible: true })).toEqual({ kind: "none" });
    // The terminal pass-through owns the cross for the terminal.
    expect(press("DPAD_RIGHT", { terminal: TERMINAL, terminalPassThrough: true })).toEqual({
      kind: "terminal-key",
      target: TERMINAL,
      input: { key: "ArrowRight", ctrl: false, shift: false, alt: false },
    });
  });

  it("leaves the cross to the system while the keyboard is up", () => {
    // The key map's "typing" column: the cross is ordinary editing navigation there.
    expect(press("DPAD_DOWN", { keyboardVisible: true })).toBeNull();
  });

  it("keeps every key that is not the cross's off the upper screen while a card is up", () => {
    // An unanswered card owns A and B; an overlay owns every key but B (P2-UX §4). A card whose
    // stops are not registered yet has no cursor to move, which is why the cross is still `none`.
    expect(press("DPAD_DOWN", { approvalVisible: true, focusVisible: true })).toEqual({
      kind: "none",
    });
    expect(press("BUTTON_A", { approvalVisible: true, focusVisible: true })).toEqual({
      kind: "approval-allow",
    });
    expect(press("BUTTON_R2", { approvalVisible: true })).toEqual({ kind: "none" });
    expect(press("DPAD_DOWN", { overlayVisible: true, focusVisible: true })).toEqual({
      kind: "none",
    });
  });

  it("gives the card the cross once its stops are registered (UX-v2 card S-12)", () => {
    const card = { approvalVisible: true, focusTrapActive: true } as const;
    expect(press("DPAD_DOWN", card)).toEqual({ kind: "focus-move", direction: "down" });
    expect(press("DPAD_UP", card)).toEqual({ kind: "focus-move", direction: "up" });
    // A presses the button the cursor is on; with the ring hidden the card keeps its own A and B.
    expect(press("BUTTON_A", { ...card, focusVisible: true })).toEqual({ kind: "focus-activate" });
    expect(press("BUTTON_A", card)).toEqual({ kind: "approval-allow" });
    expect(press("BUTTON_B", card)).toEqual({ kind: "approval-deny" });
    // THOR(p2-34b): question/approval cards with registered stops keep L1/R1 for pending
    // conversations while blocking L2/R2 workspace switches.
    expect(press("BUTTON_L1", { ...card, readReminderCount: () => 2 })).toEqual({
      kind: "reminder",
      delta: -1,
    });
    expect(press("BUTTON_R1", { ...card, readReminderCount: () => 2 })).toEqual({
      kind: "reminder",
      delta: 1,
    });
    expect(press("BUTTON_L2", { ...card, readReminderCount: () => 2 })).toEqual({ kind: "none" });
    expect(press("BUTTON_R2", { ...card, readReminderCount: () => 2 })).toEqual({ kind: "none" });
    // The cross is editing navigation again while the keyboard is up.
    expect(press("DPAD_DOWN", { ...card, keyboardVisible: true })).toEqual({ kind: "none" });
  });

  it("gives a sheet the cross too, and B still closes it (UX-v2 card S-12)", () => {
    const sheet = { overlayVisible: true, focusTrapActive: true } as const;
    expect(press("DPAD_LEFT", sheet)).toEqual({ kind: "focus-move", direction: "left" });
    expect(press("BUTTON_A", { ...sheet, focusVisible: true })).toEqual({ kind: "focus-activate" });
    expect(press("BUTTON_B", sheet)).toEqual({ kind: "dismiss-overlay" });
    expect(press("BUTTON_B", { ...sheet, keyboardVisible: true })).toEqual({
      kind: "dismiss-keyboard",
    });
    expect(press("BUTTON_L1", { ...sheet, readReminderCount: () => 2 })).toEqual({ kind: "none" });
    expect(press("BUTTON_R1", { ...sheet, readReminderCount: () => 2 })).toEqual({ kind: "none" });
    expect(press("BUTTON_L2", { ...sheet, readReminderCount: () => 2 })).toEqual({ kind: "none" });
    expect(press("BUTTON_R2", { ...sheet, readReminderCount: () => 2 })).toEqual({ kind: "none" });
  });

  it("gives the cross back to the terminal while pass-through is on", () => {
    expect(
      press("DPAD_DOWN", { terminal: TERMINAL, terminalPassThrough: true, focusVisible: true }),
    ).toEqual({
      kind: "terminal-key",
      target: TERMINAL,
      input: { key: "ArrowDown", ctrl: false, shift: false, alt: false },
    });
  });

  it("has nothing for L3 either: pass-through needs a terminal", () => {
    expect(press("BUTTON_THUMBL")).toEqual({ kind: "none" });
  });

  it("acts once per press: a key up or a repeat does nothing", () => {
    const base = { ...FREE, keyName: "BUTTON_R2", repeatCount: 0 };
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

describe("a terminal the lower editor types into", () => {
  it("types with the face buttons and the cross, keeping the mapping P2-10 fixed", () => {
    const typed = (keyName: string) => press(keyName, { terminal: TERMINAL });
    expect(typed("BUTTON_A")).toEqual({
      kind: "terminal-key",
      target: TERMINAL,
      input: { key: "Enter", ctrl: false, shift: false, alt: false },
    });
    expect(typed("BUTTON_B")).toEqual({
      kind: "terminal-key",
      target: TERMINAL,
      input: { key: "Escape", ctrl: false, shift: false, alt: false },
    });
    expect(typed("BUTTON_X")).toEqual({
      kind: "terminal-key",
      target: TERMINAL,
      input: { key: "Tab", ctrl: false, shift: false, alt: false },
    });
    expect(typed("BUTTON_Y")).toEqual({
      kind: "terminal-key",
      target: TERMINAL,
      input: { key: "c", ctrl: true, shift: false, alt: false },
    });
    expect(typed("DPAD_UP")).toMatchObject({ input: { key: "ArrowUp" } });
    expect(typed("DPAD_DOWN")).toMatchObject({ input: { key: "ArrowDown" } });
    expect(typed("DPAD_LEFT")).toMatchObject({ input: { key: "ArrowLeft" } });
    expect(typed("DPAD_RIGHT")).toMatchObject({ input: { key: "ArrowRight" } });
  });

  it("leaves the tab keys and Start their ordinary job, so there is a way off the terminal", () => {
    expect(press("BUTTON_L1", { terminal: TERMINAL, readReminderCount: () => 3 })).toEqual({
      kind: "reminder",
      delta: -1,
    });
    expect(press("BUTTON_R1", { terminal: TERMINAL, readReminderCount: () => 3 })).toEqual({
      kind: "reminder",
      delta: 1,
    });
    expect(press("BUTTON_L2", { terminal: TERMINAL })).toEqual({ kind: "workspace", delta: -1 });
    expect(press("BUTTON_R2", { terminal: TERMINAL })).toEqual({ kind: "workspace", delta: 1 });
    expect(press("BUTTON_SELECT", { terminal: TERMINAL })).toEqual({ kind: "previous-top-tab" });
    expect(press("BUTTON_START", { terminal: TERMINAL })).toEqual({ kind: "new-agent" });
    // R3 is the lower screen's own key, so the terminal does not take it.
    expect(press("BUTTON_THUMBR", { terminal: TERMINAL })).toEqual({
      kind: "bottom-tab",
      tab: "input",
    });
  });

  it("toggles pass-through with L3, whichever way the switch is", () => {
    expect(press("BUTTON_THUMBL", { terminal: TERMINAL })).toEqual({
      kind: "toggle-terminal-pass-through",
    });
    expect(press("BUTTON_THUMBL", { terminal: TERMINAL, terminalPassThrough: false })).toEqual({
      kind: "toggle-terminal-pass-through",
    });
  });

  it("gives the navigation keys back once L3 turned pass-through off", () => {
    const muted = { terminal: TERMINAL, terminalPassThrough: false };
    expect(press("BUTTON_A", muted)).toEqual({ kind: "none" });
    expect(press("BUTTON_X", muted)).toEqual({ kind: "none" });
    expect(press("BUTTON_Y", muted)).toEqual({ kind: "focus-input" });
    expect(press("BUTTON_B", { ...muted, conversationOpen: true })).toEqual({
      kind: "close-conversation",
    });
    expect(press("BUTTON_B", muted)).toEqual({ kind: "none" });
    expect(press("BUTTON_L1", { ...muted, readReminderCount: () => 2 })).toEqual({
      kind: "reminder",
      delta: -1,
    });
    expect(press("BUTTON_R2", muted)).toEqual({ kind: "workspace", delta: 1 });
    // Pass-through off is a free screen, so the cross drives the lower cursor again (card T-04).
    expect(press("DPAD_UP", muted)).toEqual({ kind: "focus-move", direction: "up" });
  });

  it("gives the approval card and an overlay the keys back first", () => {
    expect(press("BUTTON_A", { terminal: TERMINAL, approvalVisible: true })).toEqual({
      kind: "approval-allow",
    });
    expect(press("BUTTON_B", { terminal: TERMINAL, approvalVisible: true })).toEqual({
      kind: "approval-deny",
    });
    expect(press("BUTTON_A", { terminal: TERMINAL, overlayVisible: true })).toEqual({
      kind: "none",
    });
    expect(press("BUTTON_B", { terminal: TERMINAL, overlayVisible: true })).toEqual({
      kind: "dismiss-overlay",
    });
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
    const withReminders = { ...approval, readReminderCount: () => 2 };
    for (const key of [
      "BUTTON_L2",
      "BUTTON_R2",
      "BUTTON_THUMBR",
      "BUTTON_SELECT",
      "BUTTON_START",
      "BUTTON_X",
      "BUTTON_Y",
    ]) {
      expect(press(key, withReminders)).toEqual({ kind: "none" });
    }
  });

  // THOR(p2-33b review, p2-34b): the card asks a question, and the queue of other questions is how
  // the user answers it. Stepping is navigation — it allows nothing — so L1/R1 keep working.
  it("still walks the agents that need a person with L1 / R1 (THOR(p2-34b))", () => {
    const context = { ...approval, readReminderCount: () => 2 };
    expect(press("BUTTON_L1", context)).toEqual({ kind: "reminder", delta: -1 });
    expect(press("BUTTON_R1", context)).toEqual({ kind: "reminder", delta: 1 });
    // Nobody else is waiting: the press still does nothing, exactly as on a free screen.
    expect(press("BUTTON_R1", approval)).toEqual({ kind: "none" });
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
    const withReminders = { ...overlay, readReminderCount: () => 2 };
    for (const key of [
      "BUTTON_L1",
      "BUTTON_R1",
      "BUTTON_L2",
      "BUTTON_R2",
      "BUTTON_THUMBR",
      "BUTTON_SELECT",
      "BUTTON_START",
      "BUTTON_X",
      "BUTTON_Y",
    ]) {
      expect(press(key, withReminders)).toEqual({ kind: "none" });
    }
  });

  it("closes the keyboard before the overlay with B", () => {
    expect(press("BUTTON_B", { ...overlay, keyboardVisible: true })).toEqual({
      kind: "dismiss-keyboard",
    });
    expect(press("BUTTON_B", overlay)).toEqual({ kind: "dismiss-overlay" });
  });
});

describe("the right stick on the upper screen", () => {
  it("scrolls a free screen, whatever the lower screen is showing", () => {
    expect(canScrollUpperScreen(FREE)).toBe(true);
    expect(canScrollUpperScreen({ ...FREE, conversationOpen: true })).toBe(true);
    expect(canScrollUpperScreen({ ...FREE, moreSubpageOpen: true })).toBe(true);
    expect(canScrollUpperScreen({ ...FREE, keyboardVisible: true })).toBe(true);
    // A terminal keeps the keys, but the stick is still the upper screen's: rollback is exactly
    // what a stick is for.
    expect(canScrollUpperScreen({ ...FREE, terminal: TERMINAL })).toBe(true);
  });

  it("does not move the upper screen behind a card or an overlay", () => {
    expect(canScrollUpperScreen({ ...FREE, approvalVisible: true })).toBe(false);
    expect(canScrollUpperScreen({ ...FREE, overlayVisible: true })).toBe(false);
    // A question card or a sheet holding the cross is a card as well.
    expect(canScrollUpperScreen({ ...FREE, focusTrapActive: true })).toBe(false);
  });
});

// THOR(p2-33b): the right stick is the lower screen's. A page scrolls, and a menu or a sheet on
// top of it scrolls instead — that priority is the surfaces' (the newest attached sink wins), so
// the table only refuses the one screen that is asking a question.
describe("the right stick on the lower screen", () => {
  it("scrolls the lower screen whatever the page is, but not behind an approval card", () => {
    expect(canScrollLowerScreen(FREE)).toBe(true);
    expect(canScrollLowerScreen({ ...FREE, conversationOpen: true })).toBe(true);
    expect(canScrollLowerScreen({ ...FREE, moreSubpageOpen: true })).toBe(true);
    // A menu holds the cross and scrolls itself; the page under it does not move instead.
    expect(canScrollLowerScreen({ ...FREE, focusTrapActive: true })).toBe(true);
    expect(canScrollLowerScreen({ ...FREE, approvalVisible: true })).toBe(false);
  });
});

describe("the left stick's flick names the upper screen's tab step", () => {
  it("is the intent a key would resolve to", () => {
    // THOR(p2-33b review): one command behind a flick and any key that steps the bar, so the two
    // cannot walk different tabs.
    expect(stickFlickIntent(1)).toEqual({ kind: "top-tab", delta: 1 });
    expect(stickFlickIntent(-1)).toEqual({ kind: "top-tab", delta: -1 });
  });
});

describe("the right stick's flick steps the lower tab bar", () => {
  it("steps on a free screen, on any tab and any subpage", () => {
    expect(canStepLowerTab(FREE)).toBe(true);
    expect(canStepLowerTab({ ...FREE, bottomTab: "more" })).toBe(true);
    // A subpage keeps the bar: the flick goes back to the top of the tab it opens from.
    expect(canStepLowerTab({ ...FREE, moreSubpageOpen: true })).toBe(true);
    expect(canStepLowerTab({ ...FREE, keyboardVisible: true })).toBe(true);
  });

  it("leaves the bar alone while a page, a card or a sheet has the lower screen", () => {
    // The conversation page is a page of its own; leaving it with a flick would throw away what the
    // user opened. B is that page's own way back.
    expect(canStepLowerTab({ ...FREE, conversationOpen: true })).toBe(false);
    expect(canStepLowerTab({ ...FREE, focusTrapActive: true })).toBe(false);
    expect(canStepLowerTab({ ...FREE, approvalVisible: true })).toBe(false);
    expect(canStepLowerTab({ ...FREE, overlayVisible: true })).toBe(false);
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

  // THOR(browser): a browser tab's own history is the first layer inside that tab (card P2-15).
  it("goes back inside the browser page before it touches any layer of the app", () => {
    const browser = { browserCanGoBack: true };
    expect(press("BUTTON_B", browser)).toEqual({ kind: "browser-back" });
    expect(
      press("BUTTON_B", { ...browser, conversationOpen: true, moreSubpageOpen: true }),
    ).toEqual({ kind: "browser-back" });
    // Typing is the one thing B still answers first: the hand on the keyboard is asking for it.
    expect(press("BUTTON_B", { ...browser, keyboardVisible: true })).toEqual({
      kind: "dismiss-keyboard",
    });
    // An approval card and an overlay keep their own B, as they do everywhere else.
    expect(press("BUTTON_B", { ...browser, approvalVisible: true })).toEqual({
      kind: "approval-deny",
    });
    expect(press("BUTTON_B", { ...browser, overlayVisible: true })).toEqual({
      kind: "dismiss-overlay",
    });
    // No history left: the ordinary rules, unchanged.
    expect(press("BUTTON_B", { browserCanGoBack: false, conversationOpen: true })).toEqual({
      kind: "close-conversation",
    });
  });

  it("has no intent that exits: every state B can be in is a dismissal", () => {
    // One state per combination of the five facts the lower screen can report — with and without a
    // terminal holding the editor, and with pass-through on and off.
    const facts: Array<Pick<ThorKeyContext, "terminal" | "terminalPassThrough">> = [
      { terminal: null, terminalPassThrough: true },
      { terminal: TERMINAL, terminalPassThrough: true },
      { terminal: TERMINAL, terminalPassThrough: false },
    ];
    const states: ThorKeyContext[] = [];
    for (const extra of facts) {
      for (let index = 0; index < 256; index += 1) {
        states.push({
          keyboardVisible: (index & 1) !== 0,
          approvalVisible: (index & 2) !== 0,
          overlayVisible: (index & 4) !== 0,
          conversationOpen: (index & 8) !== 0,
          moreSubpageOpen: (index & 16) !== 0,
          bottomTab: "input",
          focusVisible: (index & 32) !== 0,
          focusOpenOnTop: false,
          // The card that holds the cross is a separate fact from the request being pending: a
          // lower screen can show a card the cursor never entered.
          focusTrapActive: (index & 64) !== 0,
          browserCanGoBack: (index & 128) !== 0,
          readReminderCount: () => 0,
          ...extra,
        });
      }
    }
    const allowed = new Set([
      "none",
      "dismiss-keyboard",
      "dismiss-overlay",
      "close-conversation",
      "close-more-subpage",
      "browser-back",
      "approval-deny",
      "terminal-key",
    ]);
    for (const context of states) {
      const intent = press("BUTTON_B", context);
      expect(intent).not.toBeNull();
      expect(allowed.has(intent!.kind)).toBe(true);
      // The one key B can send to a terminal is its own Escape, never something that leaves.
      if (intent!.kind === "terminal-key") expect(intent!.input.key).toBe("Escape");
    }
  });
});

it("closes the new workspace page with B after dismissing any overlay", () => {
  expect(press("BUTTON_B", { newWorkspaceOpen: true, browserCanGoBack: true })).toEqual({
    kind: "close-conversation",
  });
  expect(press("BUTTON_B", { newWorkspaceOpen: true, overlayVisible: true })).toEqual({
    kind: "dismiss-overlay",
  });
});
