/**
 * THOR(ux-11 C): A is two keys in one on a row.
 *
 * A tap is what it always was — the cursor's `focus-activate`. Held, it opens the menu of the row the
 * cursor is on, which is the pad's way to reach the menu a touch reaches with a long press. The press
 * is consumed from the moment it goes down, so a hold never also activates the row; a tap runs the
 * key table's own action when it comes back up.
 *
 * A row with no menu keeps the tap: the hold asks the row-menu registry, and the press falls back to
 * the table when nothing answers. A press that lands somewhere else first — a card, a menu that is
 * already open, the keyboard's typing mode — is passed through untouched, exactly as it was before
 * this file existed.
 */
import type { GamepadKeyEvent } from "../native-contract";
import { ROW_MENU_HOLD_MS } from "../console/row-menu";
import { findThorKeyId, type ThorKeyId, type ThorKeyContext } from "./key-table";
import { DEFAULT_PAD_BINDINGS, logicalKeyFor, type PadBindings } from "./pad-bindings";

/** What the key host does with one event. */
export type AHoldDecision =
  /** Not A, or the tail of a press this detector does not own: the key table sees the event. */
  | { kind: "pass" }
  /** The press is the hold's; nothing else may act on it. */
  | { kind: "consume" }
  /** A tap: resolve using the binding snapshot captured on DOWN. */
  | { kind: "tap"; bindings: PadBindings };

export interface AHold {
  handle(event: GamepadKeyEvent): AHoldDecision;
  /** Nothing survives the host: a pending hold is dropped. */
  dispose(): void;
}

interface Options {
  readBindings?: () => PadBindings;
  /** Opens the focused row's menu; `false` leaves the press a tap. */
  openFocusedRowMenu: () => boolean;
  /** Read when the hold fires, never at press time: the screen can change under a held key. */
  readContext: () => ThorKeyContext;
  /** Timer seam for tests; a plain `setTimeout` by default. */
  schedule?: (run: () => void, delayMs: number) => () => void;
  /** How long A has to be held; the row's touch long press uses the same number. */
  holdMs?: number;
}

interface HeldRowPress {
  physicalKey: ThorKeyId;
  bindings: PadBindings;
  phase: "held" | "opened" | "tap";
}

function defaultSchedule(run: () => void, delayMs: number): () => void {
  const timer = setTimeout(run, delayMs);
  return () => clearTimeout(timer);
}

/**
 * Whether a hold here would belong to something else: a card asking a question, a menu or sheet
 * already on top, a terminal typing the face buttons, or a screen with no cursor showing.
 */
function blocksRowMenuHold(context: ThorKeyContext): boolean {
  // The pass-through mode only means anything while a terminal is the editor's target; on its own
  // (the default) it says nothing about A.
  const terminalOwnsKeys = context.terminal !== null && context.terminalPassThrough;
  return (
    context.approvalVisible ||
    context.overlayVisible ||
    context.focusTrapActive ||
    terminalOwnsKeys ||
    !context.focusVisible
  );
}

function defaultBindings(): PadBindings {
  return DEFAULT_PAD_BINDINGS;
}

export function createAHold({
  readBindings = defaultBindings,
  openFocusedRowMenu,
  readContext,
  schedule = defaultSchedule,
  holdMs = ROW_MENU_HOLD_MS,
}: Options): AHold {
  let held: HeldRowPress | null = null;
  let cancelTimer: (() => void) | null = null;

  function clearHold(): void {
    cancelTimer?.();
    cancelTimer = null;
  }

  function fire(): void {
    cancelTimer = null;
    if (held === null || held.phase !== "held") return;
    // The screen can change under a held key: a card that appeared during the press still owns it.
    if (blocksRowMenuHold(readContext())) {
      held.phase = "tap";
      return;
    }
    // No menu on the row, or nothing answered: the press stays the tap it would have been.
    held.phase = openFocusedRowMenu() ? "opened" : "tap";
  }

  return {
    handle(event) {
      const physicalKey = findThorKeyId(event.keyName);
      if (held !== null) {
        // This press keeps its logical A identity even if settings change before release.
        if (physicalKey !== held.physicalKey) return { kind: "pass" };
        if (event.action === "down") return { kind: "consume" };
        const owned = held;
        clearHold();
        held = null;
        if (owned.phase === "opened") return { kind: "consume" };
        return { kind: "tap", bindings: owned.bindings };
      }
      if (physicalKey === null || event.action !== "down" || event.repeatCount > 0) {
        return { kind: "pass" };
      }
      const bindings = readBindings();
      if (logicalKeyFor(bindings, physicalKey) !== "a") return { kind: "pass" };
      if (blocksRowMenuHold(readContext())) return { kind: "pass" };
      held = { physicalKey, bindings, phase: "held" };
      cancelTimer = schedule(fire, holdMs);
      return { kind: "consume" };
    },
    dispose() {
      clearHold();
      held = null;
    },
  };
}
