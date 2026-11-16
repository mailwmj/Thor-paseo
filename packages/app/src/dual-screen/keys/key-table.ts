/**
 * THOR(gamepad-keys): the one table of gamepad keys, and the one place that decides what a press
 * means (P2-UX §4, P2-13, P2-13b).
 *
 * Native publishes every gamepad button press and swallows the event itself, so JS never has to
 * defend against a press falling through to the system. The only question left is which screen a
 * press talks to, and that answer is a pure function of the key plus what the lower screen is
 * showing: an approval card owns A/B, an overlay owns every key but B, a terminal owns the face
 * buttons and the cross, and a free screen gets the navigation keys.
 */
import type {
  TerminalSurfaceKeyInput,
  TerminalSurfaceTarget,
} from "@/terminal/runtime/terminal-surface-input";
import { nextConsoleTabId, type ConsoleTabId } from "../console/console-tab-store";
import type { ThorFocusGroup } from "../focus/focus-store";
import {
  DEFAULT_PAD_BINDINGS,
  logicalKeyFor,
  padActionAt,
  type PadBindings,
  type PadActionId,
} from "./pad-bindings";

/**
 * The keys this table has an opinion on: P2-13's navigation keys, the cross and L3 the terminal
 * pass-through adds. Everything else native forwards is left alone.
 */
export type ThorKeyId =
  | "a"
  | "b"
  | "x"
  | "y"
  | "dpad-up"
  | "dpad-down"
  | "dpad-left"
  | "dpad-right"
  | "l1"
  | "r1"
  | "l2"
  | "r2"
  | "l3"
  | "r3"
  | "select"
  | "start";

/**
 * The cross. The terminal pass-through sends it to the terminal, a card or sheet moves inside it,
 * and a free lower screen moves its focus cursor with it.
 */
type ThorDpadKeyId = "dpad-up" | "dpad-down" | "dpad-left" | "dpad-right";

interface ThorKeyBinding {
  id: ThorKeyId;
  /** `GamepadKeyEvent.keyName`, which native derives from `KeyEvent.keyCodeToString`. */
  keyName: string;
}

export const THOR_KEY_TABLE: readonly ThorKeyBinding[] = [
  { id: "dpad-up", keyName: "DPAD_UP" },
  { id: "dpad-down", keyName: "DPAD_DOWN" },
  { id: "dpad-left", keyName: "DPAD_LEFT" },
  { id: "dpad-right", keyName: "DPAD_RIGHT" },
  { id: "l1", keyName: "BUTTON_L1" },
  { id: "r1", keyName: "BUTTON_R1" },
  { id: "l2", keyName: "BUTTON_L2" },
  { id: "r2", keyName: "BUTTON_R2" },
  { id: "l3", keyName: "BUTTON_THUMBL" },
  { id: "r3", keyName: "BUTTON_THUMBR" },
  { id: "select", keyName: "BUTTON_SELECT" },
  { id: "start", keyName: "BUTTON_START" },
  { id: "x", keyName: "BUTTON_X" },
  { id: "y", keyName: "BUTTON_Y" },
  { id: "b", keyName: "BUTTON_B" },
  { id: "a", keyName: "BUTTON_A" },
];

const KEY_ID_BY_NAME = new Map(THOR_KEY_TABLE.map((binding) => [binding.keyName, binding.id]));

/** The key this event belongs to, or `null` for a gamepad control this card does not use. */
export function findThorKeyId(keyName: string): ThorKeyId | null {
  return KEY_ID_BY_NAME.get(keyName) ?? null;
}

/**
 * What a press does. `none` is "this key belongs to us but has nothing to do here": the press is
 * consumed and does nothing, which is what keeps a key from reaching the other screen's idea of
 * what it means.
 */
export type ThorKeyIntent =
  | { kind: "none" }
  | { kind: "top-tab"; delta: 1 | -1 }
  | { kind: "workspace"; delta: 1 | -1 }
  | { kind: "bottom-tab"; tab: ConsoleTabId; focus?: ThorFocusGroup }
  | { kind: "previous-top-tab" }
  | { kind: "new-agent" }
  | { kind: "focus-input" }
  // P2-33: X hands the lower screen's current subject to the upper screen.
  | { kind: "send-to-top"; source: ThorSendToTopSource }
  // THOR(p2-34b): L1/R1 step through the agents that need a person (moved from L2/R2 because
  // shoulder buttons are easier to reach than triggers for the more frequent action).
  | { kind: "reminder"; delta: 1 | -1 }
  | { kind: "dismiss-keyboard" }
  | { kind: "dismiss-overlay" }
  | { kind: "close-conversation" }
  | { kind: "close-more-subpage" }
  // THOR(browser): B walks the page's own history before any layer of the app (P2-15).
  | { kind: "browser-back" }
  | { kind: "approval-allow" }
  | { kind: "approval-deny" }
  | { kind: "focus-move"; direction: ThorFocusDirection }
  | { kind: "focus-activate" }
  | { kind: "terminal-key"; target: TerminalSurfaceTarget; input: TerminalSurfaceKeyInput }
  | { kind: "toggle-terminal-pass-through" };

/**
 * Which subject of the lower screen X sends to the upper screen (P2-33): the row the cursor is on,
 * or the agent the conversation page is showing. The row wins when both exist.
 */
export type ThorSendToTopSource = "focused-row" | "conversation";

/** The cross, for the focus cursor the lower screen draws itself (UX-v2 card T-04). */
export type ThorFocusDirection = "up" | "down" | "left" | "right";

/** What the lower screen is showing right now. Read at press time, never from a render. */
export interface ThorKeyContext {
  /** The lower window's keyboard is up (native reports the inset). */
  keyboardVisible: boolean;
  /** An approval card is on the lower screen. */
  approvalVisible: boolean;
  /** A popover, sheet, menu or dialog is on top of either screen. */
  overlayVisible: boolean;
  /** The lower screen shows an agent's conversation page. */
  conversationOpen: boolean;
  newWorkspaceOpen?: boolean;
  /** The lower screen is inside a "more" subpage. */
  moreSubpageOpen: boolean;
  /**
   * The terminal the lower editor is typing into — the upper screen's focused tab, unless the lower
   * conversation page has taken the editor over. `null` when the editor talks to anything else.
   */
  terminal: TerminalSurfaceTarget | null;
  /** L3's switch: false means the pad drives the lower screen even while a terminal has the editor. */
  terminalPassThrough: boolean;
  /**
   * The lower screen's tab bar position. R3 names "input" absolutely, and P2-33b's right stick
   * steps from here to the next tab in the bar's own order.
   */
  bottomTab: ConsoleTabId;
  /** The group containing the focused lower-screen stop, including when its ring is hidden by touch. */
  focusGroup?: ThorFocusGroup | null;
  /** The focused stop id, used for the projects page's row-specific horizontal behavior. */
  focusedId?: string | null;
  /**
   * The lower screen's focus cursor is showing an element (UX-v2 card T-04). A can then activate
   * that element instead of doing nothing; with no cursor it keeps the table's "nothing" answer.
   */
  focusVisible: boolean;
  /**
   * The element under that cursor has an "open on top" action of its own (P2-30): a reminder row or
   * a status row. X runs it; on every other stop X falls to the conversation page.
   */
  focusOpenOnTop: boolean;
  /**
   * How many agents are waiting for a person (P2-33): the length of the reminder list L1/R1 walk
   * (THOR(p2-34b): moved from L2/R2 because shoulders are easier to reach than triggers). An empty
   * list leaves L1/R1 nothing to step to, so they answer `none` there.
   *
   * A reader, not a number (P2-33b review): the sticks ask for this context on every reading of a
   * held stick, and walking every session's agents to answer a question the scroll never asks is
   * what made the scroll cost more than it should. Only the L1/R1 branches call it.
   */
  readReminderCount(): number;
  /**
   * A card or a sheet holds the cursor (UX-v2 card S-12): the cross moves inside it and A presses
   * the element it is on. T-04 sent the cross to `none` there; the pages that host these cards now
   * declare their own stops, so the cross belongs to the card.
   */
  focusTrapActive: boolean;
  /**
   * THOR(browser): the upper screen's browser tab can go back inside its page (P2-15). B is "one
   * layer back" everywhere, and inside a browser the page itself is the first layer: a link the
   * user followed is undone before B reaches the keyboard, the page or the app.
   */
  browserCanGoBack: boolean;
}

export interface ThorKeyPress extends ThorKeyContext {
  keyName: string;
  action: "down" | "up";
  repeatCount: number;
}

const NONE: ThorKeyIntent = { kind: "none" };

/**
 * THOR(p2-34b): L1/R1 step through the agents waiting for a person (moved from L2/R2 because
 * shoulder buttons are easier to reach than triggers for the most frequent action). The count is
 * only read here, so any other press — and a stick reading, which reads this context every frame —
 * never pays for it.
 */
function reminderIntent(delta: 1 | -1, press: ThorKeyPress): ThorKeyIntent {
  return press.readReminderCount() > 0 ? { kind: "reminder", delta } : NONE;
}

/**
 * An approval card is on screen: A allows, B denies, and nothing else moves the upper screen — Y
 * would close the page the card lives in, and L2/R2 would switch workspaces behind an unanswered
 * question.
 *
 * THOR(p2-34b): L1/R1 carry the P2-33b exception moved from L2/R2, because shoulder buttons are
 * easier to reach and browsing who else is waiting is navigation, not consent — it neither allows
 * nor denies anything.
 */
function approvalIntent(key: ThorKeyId, press: ThorKeyPress, bindings: PadBindings): ThorKeyIntent {
  if (key === "a") return { kind: "approval-allow" };
  if (key === "b") return { kind: "approval-deny" };
  const action = padActionAt(bindings, key, "press");
  if (action === "reminder-previous") return reminderIntent(-1, press);
  if (action === "reminder-next") return reminderIntent(1, press);
  return NONE;
}

/** An overlay is on screen: nothing navigates; B closes the keyboard, then the overlay. */
function overlayIntent(key: ThorKeyId, press: ThorKeyPress): ThorKeyIntent {
  if (key !== "b") return NONE;
  return press.keyboardVisible ? { kind: "dismiss-keyboard" } : { kind: "dismiss-overlay" };
}

/**
 * B walks back one layer at a time — keyboard, overlay, page — and has no layer that leaves the
 * app: there is no "exit" intent for it to reach.
 *
 * THOR(browser): a browser tab that has history puts the page above those layers (P2-15). The
 * keyboard still comes first: while someone is typing, B means "put the keyboard away", and a
 * page's history is not what the hand that just pressed B is asking for.
 */
function backIntent(press: ThorKeyPress): ThorKeyIntent {
  if (press.keyboardVisible) return { kind: "dismiss-keyboard" };
  if (press.newWorkspaceOpen) return { kind: "close-conversation" };
  if (press.browserCanGoBack) return { kind: "browser-back" };
  if (press.conversationOpen) return { kind: "close-conversation" };
  if (press.moreSubpageOpen) return { kind: "close-more-subpage" };
  return NONE;
}

/** Every key's job on a free lower screen. A only acts when the cursor is on something. */
const FREE_SCREEN_INTENTS: Record<PadActionId, (press: ThorKeyPress) => ThorKeyIntent> = {
  // P2-33: X is "send this to the upper screen". A row with the action of its own goes first — it
  // is what the cursor is on — and the conversation page's agent second. Anything else has nothing
  // to send, and the press is consumed doing nothing rather than falling through to the system.
  "send-to-top": (press) => {
    if (press.focusVisible && press.focusOpenOnTop) {
      return { kind: "send-to-top", source: "focused-row" };
    }
    if (press.conversationOpen) return { kind: "send-to-top", source: "conversation" };
    return NONE;
  },
  // P2-33: Y focuses the lower composer, and a held Y talks (`y-long-press.ts`).
  "focus-input": () => ({ kind: "focus-input" }),
  "push-to-talk": () => NONE,
  // THOR(p2-34b): shoulder buttons are easier to reach than triggers, so pending-conversation
  // navigation moved from L2/R2 to L1/R1 and workspace switching moved to L2/R2. Nothing to handle
  // still means nothing to step to.
  "reminder-previous": (press) => reminderIntent(-1, press),
  "reminder-next": (press) => reminderIntent(1, press),
  "workspace-previous": () => ({ kind: "workspace", delta: -1 }),
  "workspace-next": () => ({ kind: "workspace", delta: 1 }),
  // L3 has one job, and it needs a terminal: everywhere else the press is consumed doing nothing.
  "toggle-terminal-pass-through": () => NONE,
  // P2-33: R3 is the way back to the input page from wherever the lower screen is.
  "bottom-tab-input": () => ({ kind: "bottom-tab", tab: "input" }),
  "previous-top-tab": () => ({ kind: "previous-top-tab" }),
  "new-agent": () => ({ kind: "new-agent" }),
};

const DPAD_KEY_IDS = new Set<ThorKeyId>(["dpad-up", "dpad-down", "dpad-left", "dpad-right"]);

function isDpadKeyId(key: ThorKeyId): key is ThorDpadKeyId {
  return DPAD_KEY_IDS.has(key);
}

const DPAD_DIRECTION: Record<ThorDpadKeyId, ThorFocusDirection> = {
  "dpad-up": "up",
  "dpad-down": "down",
  "dpad-left": "left",
  "dpad-right": "right",
};

/**
 * A card or a sheet holds the lower screen, so the cross belongs to it (UX-v2 card S-12): ↑↓←→ move
 * the cursor inside the card, A presses whatever it is on, and B keeps the layer's own meaning —
 * deny on an approval card, close on a sheet. This is the branch T-04 left as `none`.
 */
function trappedIntent(key: ThorKeyId, press: ThorKeyPress, bindings: PadBindings): ThorKeyIntent {
  if (isDpadKeyId(key)) {
    if (press.keyboardVisible) return NONE;
    return { kind: "focus-move", direction: DPAD_DIRECTION[key] };
  }
  if (key === "a") {
    // The cursor is on a button, so A presses that button. With the ring hidden by a touch the card
    // keeps its own A: allow on an approval, nothing on a sheet.
    if (press.focusVisible) return { kind: "focus-activate" };
    return press.approvalVisible ? { kind: "approval-allow" } : NONE;
  }
  if (press.approvalVisible) return approvalIntent(key, press, bindings);
  return overlayIntent(key, press);
}

/**
 * A free lower screen gives ←/→ to the tab bar for every ordinary console page. The tab bar itself
 * and the five list pages both switch tabs; a projects row keeps the existing focus movement path so
 * a future row-specific horizontal action can own those keys. Conversations, cards, sheets and the
 * terminal pass-through are handled above this function.
 */
function freeScreenIntent(
  key: ThorKeyId,
  press: ThorKeyPress,
  bindings: PadBindings,
): ThorKeyIntent | null {
  if (isDpadKeyId(key)) {
    if (press.keyboardVisible) return null;
    const horizontal = key === "dpad-left" || key === "dpad-right";
    if (horizontal && (press.conversationOpen || press.newWorkspaceOpen || press.moreSubpageOpen)) {
      return { kind: "focus-move", direction: DPAD_DIRECTION[key] };
    }
    const projectRow = press.focusedId?.startsWith("console-projects:project-row:") === true;
    if (
      horizontal &&
      !projectRow &&
      (press.focusGroup === "tabbar" || press.focusGroup === "content")
    ) {
      const delta = key === "dpad-left" ? -1 : 1;
      return {
        kind: "bottom-tab",
        tab: nextConsoleTabId(press.bottomTab, delta),
        focus: press.focusGroup,
      };
    }
    return { kind: "focus-move", direction: DPAD_DIRECTION[key] };
  }
  if (key === "a") return press.focusVisible ? { kind: "focus-activate" } : NONE;
  if (key === "b") return backIntent(press);
  const action = padActionAt(bindings, key, "press");
  return action === null ? NONE : FREE_SCREEN_INTENTS[action](press);
}

/**
 * The keys that type into the terminal instead of navigating (P2-UX §4, the mapping P2-10 fixed):
 * the face buttons and the cross. `null` for the keys that keep their ordinary job there — L1/R1,
 * L2/R2, R3, Select and Start — so there is always a way off the terminal tab.
 */
function terminalInputFor(key: ThorKeyId): TerminalSurfaceKeyInput | null {
  switch (key) {
    case "a":
      return { key: "Enter", ctrl: false, shift: false, alt: false };
    case "b":
      return { key: "Escape", ctrl: false, shift: false, alt: false };
    case "x":
      return { key: "Tab", ctrl: false, shift: false, alt: false };
    case "y":
      return { key: "c", ctrl: true, shift: false, alt: false };
    case "dpad-up":
      return { key: "ArrowUp", ctrl: false, shift: false, alt: false };
    case "dpad-down":
      return { key: "ArrowDown", ctrl: false, shift: false, alt: false };
    case "dpad-left":
      return { key: "ArrowLeft", ctrl: false, shift: false, alt: false };
    case "dpad-right":
      return { key: "ArrowRight", ctrl: false, shift: false, alt: false };
    case "l1":
    case "r1":
    case "l2":
    case "r2":
    case "l3":
    case "r3":
    case "select":
    case "start":
      return null;
  }
}

/**
 * The upper screen shows a terminal the lower editor types into: the face buttons and the cross
 * reach that terminal, L3 flips pass-through off and on, and every other key keeps its ordinary
 * job. With pass-through off this is the free screen again, which is how the user gets the
 * navigation keys back without leaving the terminal tab.
 */
function terminalIntent(
  key: ThorKeyId,
  press: ThorKeyPress,
  target: TerminalSurfaceTarget,
  bindings: PadBindings,
): ThorKeyIntent | null {
  if (padActionAt(bindings, key, "press") === "toggle-terminal-pass-through") {
    return { kind: "toggle-terminal-pass-through" };
  }
  if (press.terminalPassThrough) {
    const input = terminalInputFor(key);
    if (input) return { kind: "terminal-key", target, input };
  }
  return freeScreenIntent(key, press, bindings);
}

/**
 * Whether the right stick may scroll the upper screen right now (P2-UX §4, card P2-14).
 *
 * The stick is not a key and never reaches the terminal, so the priority is only about what the
 * player is being asked: a card or an overlay on the lower screen owns the attention, and moving the
 * upper screen behind an unanswered question is exactly what the key table refuses to do there. A
 * trap counts as a card — it is a card or a sheet that holds the cross.
 *
 * Read once per frame of a held stick, never from a render: the lower screen can change under it.
 */
export function canScrollUpperScreen(context: ThorKeyContext): boolean {
  if (context.focusTrapActive) return false;
  if (context.approvalVisible) return false;
  if (context.overlayVisible) return false;
  return true;
}

/**
 * THOR(p2-33b): the intent a left-stick ←→ flick asks for — the upper screen's next tab.
 *
 * A stick is not a key, so a flick never goes through [resolveThorKeyIntent]; it still names the key
 * table's own command, so one intent sits behind both a flick and any key that steps the bar, and
 * `applyThorKeyIntent` is what runs it either way.
 */
export function stickFlickIntent(direction: 1 | -1): Extract<ThorKeyIntent, { kind: "top-tab" }> {
  return { kind: "top-tab", delta: direction };
}

/**
 * Whether the right stick may scroll the lower screen right now (P2-33b).
 *
 * The lower screen's own pages attach their scrollers, and a menu or a sheet attaches its own on top
 * of them, so the stick follows whatever the user is looking at without the table choosing between
 * them. The one surface that must not move is the approval card: it is asking a question, and a page
 * scrolling behind it would be a page scrolling for nothing.
 */
export function canScrollLowerScreen(context: ThorKeyContext): boolean {
  return !context.approvalVisible;
}

/**
 * Whether a right-stick flick may step the lower tab bar (P2-33b).
 *
 * A conversation page is a page of its own — B is its way back, and a flick there would throw away
 * what the user opened. A card, a sheet or a menu is asking something, and a flick inside one would
 * change the page under the thing that has the user's attention.
 */
export function canStepLowerTab(context: ThorKeyContext): boolean {
  if (context.conversationOpen) return false;
  if (context.focusTrapActive) return false;
  if (context.approvalVisible) return false;
  if (context.overlayVisible) return false;
  return true;
}

/**
 * The priority, in the order the cards fix it: approval card, then overlay, then the terminal
 * pass-through, then the free screen. A key this table does not hold returns `null` and is left
 * alone.
 */
export function resolveThorKeyIntent(
  press: ThorKeyPress,
  bindings: PadBindings = DEFAULT_PAD_BINDINGS,
): ThorKeyIntent | null {
  const physicalKey = findThorKeyId(press.keyName);
  if (!physicalKey) return null;
  const key = logicalKeyFor(bindings, physicalKey);
  // One press is one action: UP is the tail of a DOWN already acted on, and a repeat is the same
  // press held down.
  if (press.action !== "down" || press.repeatCount > 0) return NONE;
  if (press.focusTrapActive) return trappedIntent(key, press, bindings);
  if (press.approvalVisible) return approvalIntent(key, press, bindings);
  if (press.overlayVisible) return overlayIntent(key, press);
  if (press.terminal) return terminalIntent(key, press, press.terminal, bindings);
  return freeScreenIntent(key, press, bindings);
}
