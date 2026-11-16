/**
 * THOR(speech) P2-16: the hold key is two keys in one. P2-33 moved it from X to Y, unchanged.
 *
 * A tap is what it always was — the key table's `focus-input`. Held, it is push-to-talk: the phone's
 * recognizer starts once the hold is long enough to be meant, and letting go stops it. The press is
 * consumed from the moment it goes down, so a hold never also focuses the editor, and a tap runs the
 * table's own action when it comes back up.
 *
 * What the lower screen is showing decides whether talking is allowed at all: a popup, another
 * focus trap, or a terminal the face buttons are typing into. A question card accepts the hold;
 * elsewhere the press is passed through untouched, so a card's own key — or the terminal's Ctrl+C —
 * still acts on the way down instead of waiting for the hand to come up.
 */
import type { GamepadKeyEvent } from "../native-contract";
import { findThorKeyId, type ThorKeyContext, type ThorKeyId } from "./key-table";
import {
  DEFAULT_PAD_BINDINGS,
  physicalKeyForAction,
  padActionAt,
  type PadBindings,
  type PadActionId,
} from "./pad-bindings";

/** How long Y has to be held before the press is a hold and not a tap. */
export const Y_HOLD_MS = 350;

/** Talking: started provisionally on press-down, confirmed at hold threshold or cancelled on tap. */
export interface YHoldSpeech {
  /** `false` means nothing can take the words, so this press stays a tap. */
  start(): boolean;
  /** Promotes the provisional recording into a confirmed hold session. */
  confirm(): void;
  /** Discards a short-press recording silently before the hold threshold. */
  cancel(): void;
  stop(): void;
}

/** What the key host does with one event. */
export type YHoldDecision =
  /** Not Y, or the tail of a press this detector does not own: the key table sees the event. */
  | { kind: "pass" }
  /** The press is the hold's; nothing else may act on it. */
  | { kind: "consume" }
  /** A tap: run the key table's action for a fresh Y press. */
  | { kind: "tap" };

export interface YHold {
  handle(event: GamepadKeyEvent): YHoldDecision;
  /** Nothing survives the host: a pending hold is dropped and a running session stopped. */
  dispose(): void;
}

interface Options {
  speech: YHoldSpeech;
  readBindings?: () => PadBindings;
  /** Read when the hold fires, never at press time: the screen can change under a held key. */
  readContext: () => ThorKeyContext;
  /** Timer seam for tests; a plain `setTimeout` by default. */
  schedule?: (run: () => void, delayMs: number) => () => void;
}

type Phase = "idle" | "provisional" | "talking" | "tap-pending";

function defaultSchedule(run: () => void, delayMs: number): () => void {
  const timer = setTimeout(run, delayMs);
  return () => clearTimeout(timer);
}

/**
 * Whether talking here belongs to somebody else: a popup, a non-question card holding the
 * cursor, or a terminal the face buttons are typing into.
 *
 * The pass-through switch on its own says nothing — it only means anything while a terminal is the
 * editor's target. P2-33: held, Y is the terminal's Ctrl+C there, and a hold that armed speech would
 * take the interruption away from the command that is running.
 */
function blocksSpeechHold(context: ThorKeyContext, pressAction: PadActionId | null): boolean {
  const reminderPress = pressAction === "reminder-previous" || pressAction === "reminder-next";
  const approvalOwnsPress = context.approvalVisible && reminderPress;
  const terminalOwnsKeys = context.terminal !== null && context.terminalPassThrough;
  return (
    approvalOwnsPress ||
    context.overlayVisible ||
    (context.focusTrapActive && !context.approvalVisible) ||
    terminalOwnsKeys
  );
}

function defaultBindings(): PadBindings {
  return DEFAULT_PAD_BINDINGS;
}

export function createYHold({
  speech,
  readContext,
  readBindings = defaultBindings,
  schedule = defaultSchedule,
}: Options): YHold {
  let phase: Phase = "idle";
  let ownedKey: ThorKeyId | null = null;
  let ownedPressAction: PadActionId | null = null;
  let cancelTimer: (() => void) | null = null;

  function clearHold(): void {
    cancelTimer?.();
    cancelTimer = null;
  }

  function fire(): void {
    cancelTimer = null;
    if (phase !== "provisional") return;
    // The screen can change under a held key: a blocking surface that appeared still owns the press,
    // so drop the provisional capture and fall back to the tap outcome on release.
    if (blocksSpeechHold(readContext(), ownedPressAction)) {
      phase = "tap-pending";
      speech.cancel();
      return;
    }
    phase = "talking";
    speech.confirm();
  }

  return {
    handle(event) {
      const key = findThorKeyId(event.keyName);
      // Bindings may change during a press; its release still belongs to the key that started it.
      if (phase !== "idle") {
        if (key !== ownedKey) return { kind: "pass" };
      } else {
        if (key === null || key !== physicalKeyForAction(readBindings(), "push-to-talk")) {
          return { kind: "pass" };
        }
      }
      if (event.repeatCount > 0) return { kind: "consume" };
      if (event.action === "down") {
        // A conflicting card or popup owns Y: no capture starts, and the key table gets the press on
        // the way down exactly as it did before this card.
        const pressAction = key === null ? null : padActionAt(readBindings(), key, "press");
        if (blocksSpeechHold(readContext(), pressAction)) return { kind: "pass" };
        // A second down without an up is the same press still going: arm once.
        if (phase === "idle") {
          ownedKey = key;
          ownedPressAction = pressAction;
          if (speech.start()) {
            phase = "provisional";
            cancelTimer = schedule(fire, Y_HOLD_MS);
          } else {
            // Nothing to talk into: retain ownership of this press so release still runs the tap action.
            phase = "tap-pending";
          }
        }
        return { kind: "consume" };
      }
      if (phase === "talking") {
        phase = "idle";
        speech.stop();
        return { kind: "consume" };
      }
      if (phase === "provisional") {
        clearHold();
        phase = "idle";
        speech.cancel();
        return { kind: "tap" };
      }
      if (phase === "tap-pending") {
        phase = "idle";
        return { kind: "tap" };
      }
      return { kind: "pass" };
    },
    dispose() {
      clearHold();
      if (phase === "provisional") speech.cancel();
      if (phase === "talking") speech.stop();
      phase = "idle";
      ownedKey = null;
      ownedPressAction = null;
    },
  };
}
