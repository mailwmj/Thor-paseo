/**
 * THOR(gamepad-keys): the one table of gamepad keys, and the one place that decides what a press
 * means (P2-UX §4, P2-13).
 *
 * Native publishes every gamepad button press and swallows the event itself, so JS never has to
 * defend against a press falling through to the system. The only question left is which screen a
 * press talks to, and that answer is a pure function of the key plus what the lower screen is
 * showing: an approval card owns A/B, an overlay owns every key but B, and a free screen gets the
 * navigation keys.
 */

/** The keys P2-13 gives a meaning to. Everything else native forwards is left alone. */
export type ThorKeyId = "a" | "b" | "x" | "y" | "l1" | "r1" | "l2" | "r2" | "select" | "start";

interface ThorKeyBinding {
  id: ThorKeyId;
  /** `GamepadKeyEvent.keyName`, which native derives from `KeyEvent.keyCodeToString`. */
  keyName: string;
}

export const THOR_KEY_TABLE: readonly ThorKeyBinding[] = [
  { id: "l1", keyName: "BUTTON_L1" },
  { id: "r1", keyName: "BUTTON_R1" },
  { id: "l2", keyName: "BUTTON_L2" },
  { id: "r2", keyName: "BUTTON_R2" },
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
  | { kind: "previous-top-tab" }
  | { kind: "new-agent" }
  | { kind: "focus-input" }
  | { kind: "back-to-input" }
  | { kind: "dismiss-keyboard" }
  | { kind: "dismiss-overlay" }
  | { kind: "close-conversation" }
  | { kind: "close-more-subpage" }
  | { kind: "approval-allow" }
  | { kind: "approval-deny" };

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
  /** The lower screen is inside a "more" subpage. */
  moreSubpageOpen: boolean;
}

export interface ThorKeyPress extends ThorKeyContext {
  keyName: string;
  action: "down" | "up";
  repeatCount: number;
}

const NONE: ThorKeyIntent = { kind: "none" };

/**
 * An approval card is on screen: A allows, B denies, and nothing else moves the upper screen — Y
 * would close the page the card lives in, and L/R would switch tabs behind an unanswered question.
 */
function approvalIntent(key: ThorKeyId): ThorKeyIntent {
  if (key === "a") return { kind: "approval-allow" };
  if (key === "b") return { kind: "approval-deny" };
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
 */
function backIntent(press: ThorKeyPress): ThorKeyIntent {
  if (press.keyboardVisible) return { kind: "dismiss-keyboard" };
  if (press.conversationOpen) return { kind: "close-conversation" };
  if (press.moreSubpageOpen) return { kind: "close-more-subpage" };
  return NONE;
}

/** Every key's job on a free lower screen. A has nothing to confirm until a card offers it. */
const FREE_SCREEN_INTENTS: Record<ThorKeyId, (press: ThorKeyPress) => ThorKeyIntent> = {
  a: () => NONE,
  b: backIntent,
  x: () => ({ kind: "focus-input" }),
  y: () => ({ kind: "back-to-input" }),
  l1: () => ({ kind: "top-tab", delta: -1 }),
  r1: () => ({ kind: "top-tab", delta: 1 }),
  l2: () => ({ kind: "workspace", delta: -1 }),
  r2: () => ({ kind: "workspace", delta: 1 }),
  select: () => ({ kind: "previous-top-tab" }),
  start: () => ({ kind: "new-agent" }),
};

/**
 * The priority, in the order the card fixes it: approval card, then overlay, then the free screen.
 * A key this table does not hold returns `null` and is left alone.
 */
export function resolveThorKeyIntent(press: ThorKeyPress): ThorKeyIntent | null {
  const key = findThorKeyId(press.keyName);
  if (!key) return null;
  // One press is one action: UP is the tail of a DOWN already acted on, and a repeat is the same
  // press held down.
  if (press.action !== "down" || press.repeatCount > 0) return NONE;
  if (press.approvalVisible) return approvalIntent(key);
  if (press.overlayVisible) return overlayIntent(key, press);
  return FREE_SCREEN_INTENTS[key](press);
}
