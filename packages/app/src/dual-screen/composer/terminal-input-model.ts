// THOR(terminal-pass-through): the key set and key mapping the lower screen adds for a terminal
// target. The keys reuse the labels the upper key bar already uses; `|~/-` fill the 2x6 grid.
import type { GamepadKeyEvent } from "@/dual-screen/native-contract";
import type { TerminalSurfaceKeyInput } from "@/terminal/runtime/terminal-surface-input";

export interface TerminalKeyBarButton {
  id: string;
  label: string;
  /** Key name understood by `encodeTerminalKeyInput`; single characters are sent as typed. */
  key: string;
}

export type TerminalKeyBarControl =
  | { type: "key"; button: TerminalKeyBarButton }
  | { type: "modifier"; modifier: "ctrl" };

const key = (id: string, label: string, value: string): TerminalKeyBarControl => ({
  type: "key",
  button: { id, label, key: value },
});

const CTRL: TerminalKeyBarControl = { type: "modifier", modifier: "ctrl" };

export const TERMINAL_KEY_BAR_ROWS: readonly (readonly TerminalKeyBarControl[])[] = [
  [
    key("esc", "Esc", "Escape"),
    key("tab", "Tab", "Tab"),
    CTRL,
    key("up", "↑", "ArrowUp"),
    key("down", "↓", "ArrowDown"),
    key("enter", "Enter", "Enter"),
  ],
  [
    key("left", "←", "ArrowLeft"),
    key("right", "→", "ArrowRight"),
    key("pipe", "|", "|"),
    key("tilde", "~", "~"),
    key("slash", "/", "/"),
    key("dash", "-", "-"),
  ],
];

export interface TerminalKeyBarState {
  /** Sticky: applies to the next key press and clears itself. */
  ctrl: boolean;
}

export const IDLE_TERMINAL_KEY_BAR_STATE: TerminalKeyBarState = { ctrl: false };

export function terminalKeyBarControlId(control: TerminalKeyBarControl): string {
  return control.type === "modifier" ? control.modifier : control.button.id;
}

export function terminalKeyBarControlLabel(control: TerminalKeyBarControl): string {
  return control.type === "modifier" ? "Ctrl" : control.button.label;
}

/**
 * One press of one control: a modifier only changes the sticky state, a key becomes the input for
 * the terminal and consumes whatever modifiers were pending.
 */
export function pressTerminalKeyBarControl(
  state: TerminalKeyBarState,
  control: TerminalKeyBarControl,
): { state: TerminalKeyBarState; input: TerminalSurfaceKeyInput | null } {
  if (control.type === "modifier") {
    return { state: { ctrl: !state.ctrl }, input: null };
  }
  return {
    state: IDLE_TERMINAL_KEY_BAR_STATE,
    input: { key: control.button.key, ctrl: state.ctrl, shift: false, alt: false },
  };
}

/** A submitted line reaches the terminal as its text followed by Enter. */
export const TERMINAL_ENTER_INPUT: TerminalSurfaceKeyInput = {
  key: "Enter",
  ctrl: false,
  shift: false,
  alt: false,
};

/**
 * Ctrl is sticky: the next key press becomes that control chord, whichever surface supplies the
 * key — the bar or the keyboard in the line editor. Any other text change consumes it.
 */
export function pressStickyCtrl(
  state: TerminalKeyBarState,
  currentText: string,
  nextText: string,
): { state: TerminalKeyBarState; input: TerminalSurfaceKeyInput | null } {
  if (!state.ctrl) return { state, input: null };
  const typed = singleAppendedCharacter(currentText, nextText);
  return {
    state: IDLE_TERMINAL_KEY_BAR_STATE,
    input: typed ? { key: typed, ctrl: true, shift: false, alt: false } : null,
  };
}

function singleAppendedCharacter(current: string, next: string): string | null {
  return next.length === current.length + 1 && next.startsWith(current)
    ? next.slice(current.length)
    : null;
}

/**
 * P2-UX §4/§3: while the upper screen shows a terminal, the lower screen's pad drives it. Text keys
 * never reach here — native only emits `onGamepadKey` for the buttons the router claims.
 */
const GAMEPAD_TERMINAL_KEYS: Record<string, TerminalSurfaceKeyInput> = {
  BUTTON_A: { key: "Enter", ctrl: false, shift: false, alt: false },
  BUTTON_B: { key: "Escape", ctrl: false, shift: false, alt: false },
  BUTTON_X: { key: "Tab", ctrl: false, shift: false, alt: false },
  BUTTON_Y: { key: "c", ctrl: true, shift: false, alt: false },
  DPAD_UP: { key: "ArrowUp", ctrl: false, shift: false, alt: false },
  DPAD_DOWN: { key: "ArrowDown", ctrl: false, shift: false, alt: false },
  DPAD_LEFT: { key: "ArrowLeft", ctrl: false, shift: false, alt: false },
  DPAD_RIGHT: { key: "ArrowRight", ctrl: false, shift: false, alt: false },
};

export function resolveGamepadTerminalInput(
  event: GamepadKeyEvent,
): TerminalSurfaceKeyInput | null {
  if (event.window !== "bottom" || event.action !== "down") return null;
  return GAMEPAD_TERMINAL_KEYS[event.keyName] ?? null;
}
