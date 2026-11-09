import { describe, expect, it } from "vitest";
import { encodeTerminalKeyInput } from "@getpaseo/protocol/terminal-key-input";
import type { GamepadKeyEvent } from "@/dual-screen/native-contract";
import {
  IDLE_TERMINAL_KEY_BAR_STATE,
  pressStickyCtrl,
  pressTerminalKeyBarControl,
  resolveGamepadTerminalInput,
  TERMINAL_ENTER_INPUT,
  TERMINAL_KEY_BAR_ROWS,
  terminalKeyBarControlId,
  type TerminalKeyBarState,
  type TerminalKeyBarControl,
} from "./terminal-input-model";

function findControl(id: string): TerminalKeyBarControl {
  for (const row of TERMINAL_KEY_BAR_ROWS) {
    for (const control of row) {
      if (terminalKeyBarControlId(control) === id) return control;
    }
  }
  throw new Error(`no control ${id}`);
}

/** What the terminal receives for one press of the named key, after the encoder. */
function pressAndEncode(id: string, state: TerminalKeyBarState = IDLE_TERMINAL_KEY_BAR_STATE) {
  const pressed = pressTerminalKeyBarControl(state, findControl(id));
  return {
    state: pressed.state,
    data: pressed.input ? encodeTerminalKeyInput(pressed.input) : null,
  };
}

function gamepad(overrides: Partial<GamepadKeyEvent>): GamepadKeyEvent {
  return {
    keyCode: 0,
    keyName: "BUTTON_A",
    action: "down",
    repeatCount: 0,
    window: "bottom",
    deviceName: "pad",
    synthetic: false,
    ...overrides,
  };
}

describe("lower terminal key bar", () => {
  it("fills the 2x6 grid the upper terminal bar already uses", () => {
    expect(TERMINAL_KEY_BAR_ROWS.map((row) => row.map(terminalKeyBarControlId))).toEqual([
      ["esc", "tab", "ctrl", "up", "down", "enter"],
      ["left", "right", "pipe", "tilde", "slash", "dash"],
    ]);
  });

  it("sends the terminal's own sequences for every key it shows", () => {
    expect(pressAndEncode("esc").data).toBe("\x1b");
    expect(pressAndEncode("tab").data).toBe("\t");
    expect(pressAndEncode("enter").data).toBe("\r");
    expect(pressAndEncode("up").data).toBe("\x1b[A");
    expect(pressAndEncode("down").data).toBe("\x1b[B");
    expect(pressAndEncode("right").data).toBe("\x1b[C");
    expect(pressAndEncode("left").data).toBe("\x1b[D");
    expect(pressAndEncode("pipe").data).toBe("|");
    expect(pressAndEncode("tilde").data).toBe("~");
    expect(pressAndEncode("slash").data).toBe("/");
    expect(pressAndEncode("dash").data).toBe("-");
  });

  it("holds ctrl for exactly one following key", () => {
    const armed = pressAndEncode("ctrl");
    expect(armed.data).toBeNull();
    expect(armed.state).toEqual({ ctrl: true });
    // Ctrl + C is the interrupt the user asks for by arming ctrl and then pressing c.
    const interrupt = pressStickyCtrl(armed.state, "", "c");
    expect(interrupt.input).not.toBeNull();
    expect(encodeTerminalKeyInput(interrupt.input!)).toBe("\x03");
    expect(interrupt.state.ctrl).toBe(false);
    // The next key is a plain one again.
    expect(pressStickyCtrl(interrupt.state, "", "c").input).toBeNull();
    // A bar key consumes the modifier the same way.
    expect(pressAndEncode("esc", { ctrl: true }).data).toBe("\x1b");
    expect(pressAndEncode("esc", armed.state).state.ctrl).toBe(false);
  });

  it("turns an armed ctrl plus a typed character into a chord, and a paste into plain text", () => {
    const chord = pressStickyCtrl({ ctrl: true }, "ls", "lsc");
    expect(chord.input && encodeTerminalKeyInput(chord.input)).toBe("\x03");
    expect(chord.state.ctrl).toBe(false);
    expect(pressStickyCtrl({ ctrl: true }, "ls", "ls -la").input).toBeNull();
    expect(pressStickyCtrl({ ctrl: true }, "ls", "ls").input).toBeNull();
  });

  it("sends a submitted line as its text followed by enter", () => {
    expect(encodeTerminalKeyInput(TERMINAL_ENTER_INPUT)).toBe("\r");
  });
});

describe("pad keys while the terminal is the target", () => {
  it("maps the lower screen's pad to the same keys the bar shows", () => {
    expect(resolveGamepadTerminalInput(gamepad({ keyName: "BUTTON_A" }))).toMatchObject({
      key: "Enter",
    });
    expect(resolveGamepadTerminalInput(gamepad({ keyName: "BUTTON_B" }))).toMatchObject({
      key: "Escape",
    });
    expect(resolveGamepadTerminalInput(gamepad({ keyName: "BUTTON_X" }))).toMatchObject({
      key: "Tab",
    });
    expect(
      encodeTerminalKeyInput(resolveGamepadTerminalInput(gamepad({ keyName: "BUTTON_Y" }))!),
    ).toBe("\x03");
    expect(
      encodeTerminalKeyInput(resolveGamepadTerminalInput(gamepad({ keyName: "DPAD_LEFT" }))!),
    ).toBe("\x1b[D");
    expect(
      encodeTerminalKeyInput(resolveGamepadTerminalInput(gamepad({ keyName: "DPAD_RIGHT" }))!),
    ).toBe("\x1b[C");
  });

  it("ignores the upper window, releases and keys it does not own", () => {
    expect(resolveGamepadTerminalInput(gamepad({ window: "top" }))).toBeNull();
    expect(resolveGamepadTerminalInput(gamepad({ action: "up" }))).toBeNull();
    expect(resolveGamepadTerminalInput(gamepad({ keyName: "START" }))).toBeNull();
    expect(resolveGamepadTerminalInput(gamepad({ keyName: "BUTTON_L1" }))).toBeNull();
  });
});
