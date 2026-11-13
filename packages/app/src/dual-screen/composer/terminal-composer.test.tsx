/** @vitest-environment jsdom */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { encodeTerminalKeyInput } from "@getpaseo/protocol/terminal-key-input";
import type { GamepadKeyEvent } from "@/dual-screen/native-contract";
import { terminalSurfaceInput } from "@/terminal/runtime/terminal-surface-input";

interface EditorStubProps {
  onChangeText?: (text: string) => void;
  onSubmitEditing?: () => void;
  placeholder?: string;
  /** S-11: the pass-through mark drawn in front of the text. */
  testID?: string;
}

interface EditorStubHandle {
  focus(): void;
  getText(): string;
  replaceText(text: string): void;
  reset(): void;
}

/**
 * The line editor is the app's `EditingTextInput` (an uncontrolled input). This stub keeps the
 * same contract — change, submit, and the imperative `replaceText`/`reset` the composer drives —
 * without a layout pass the terminal's one-line frame depends on.
 */
const editor = vi.hoisted(() => ({
  props: null as EditorStubProps | null,
  text: "",
}));

vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
vi.mock("@/components/ui/text-input", async () => {
  const { forwardRef, useImperativeHandle } = await import("react");
  return {
    EditingTextInput: forwardRef<EditorStubHandle, EditorStubProps>(
      function EditingTextInputStub(props, ref) {
        editor.props = props;
        useImperativeHandle(ref, () => ({
          focus: () => {},
          getText: () => editor.text,
          replaceText: (text: string) => {
            editor.text = text;
          },
          reset: () => {
            editor.text = "";
          },
        }));
        return <div data-testid={props.testID ?? "terminal-editor"} />;
      },
    ),
  };
});
vi.mock("@/composer/bottom-surface-focus", () => ({
  bottomSurfaceFocus: { register: () => () => {} },
}));

/** Subscriptions the composer must not make any more (P2-13b). */
const padHandlers = vi.hoisted(() => ({ current: [] as ((event: GamepadKeyEvent) => void)[] }));
/** THOR(speech) P2-16: the recognizer the composer's editor is the sink for. */
const speech = vi.hoisted(() => ({
  handlers: null as null | {
    onPartial: (event: { text: string }) => void;
    onResult: (event: { text: string }) => void;
    onError: (event: { code: string }) => void;
    onEnd: () => void;
  },
}));
vi.mock("@/dual-screen/native", () => ({
  subscribeGamepadKey: (handler: (event: GamepadKeyEvent) => void) => {
    padHandlers.current.push(handler);
    return () => {
      padHandlers.current = padHandlers.current.filter((entry) => entry !== handler);
    };
  },
  isSpeechSupported: () => true,
  subscribeSpeech: (handlers: typeof speech.handlers) => {
    speech.handlers = handlers;
    return () => {
      speech.handlers = null;
    };
  },
  startSpeech: () => Promise.resolve(true),
  stopSpeech: () => {},
  cancelSpeech: () => {},
}));

import { terminalPassThroughMode } from "../keys/terminal-pass-through-mode";
import { startSpeechSession } from "../speech/speech-session";
import { TerminalComposer } from "./terminal-composer";

interface Sent {
  type: "key" | "text";
  input?: { key: string; ctrl: boolean; shift: boolean; alt: boolean };
  text?: string;
}

const sent: Sent[] = [];
let release: (() => void) | null = null;

function terminalData(entry: Sent): string {
  return entry.type === "text" ? (entry.text ?? "") : encodeTerminalKeyInput(entry.input!);
}

async function render(node: HTMLElement, root: Root) {
  return act(async () => {
    root.render(<TerminalComposer serverId="host" terminalId="term-1" />);
  });
}

describe("lower terminal composer", () => {
  beforeEach(() => {
    sent.length = 0;
    editor.props = null;
    editor.text = "";
    padHandlers.current = [];
    terminalPassThroughMode.reset();
    release = terminalSurfaceInput.register(
      { serverId: "host", terminalId: "term-1" },
      {
        sendKey: (input) => sent.push({ type: "key", input }),
        sendText: (text) => sent.push({ type: "text", text }),
      },
    );
  });

  afterEach(() => {
    release?.();
    release = null;
    terminalPassThroughMode.reset();
  });

  it("shows the special keys and sends each one straight to the terminal", async () => {
    const node = document.createElement("div");
    const root = createRoot(node);
    await render(node, root);
    const keys = Array.from(node.querySelectorAll<HTMLElement>('[data-testid^="terminal-key-"]'));
    expect(keys.map((key) => key.getAttribute("data-testid"))).toEqual([
      "terminal-key-esc",
      "terminal-key-tab",
      "terminal-key-ctrl",
      "terminal-key-up",
      "terminal-key-down",
      "terminal-key-enter",
      "terminal-key-left",
      "terminal-key-right",
      "terminal-key-pipe",
      "terminal-key-tilde",
      "terminal-key-slash",
      "terminal-key-dash",
    ]);
    await act(async () => {
      node.querySelector<HTMLElement>('[data-testid="terminal-key-esc"]')!.click();
    });
    expect(sent.map(terminalData)).toEqual(["\x1b"]);
    await act(async () => root.unmount());
  });

  it("marks the editor while the pad types into the terminal, and unmarks it when muted", async () => {
    const node = document.createElement("div");
    const root = createRoot(node);
    await render(node, root);
    // L3 starts on: the pad owns the terminal, so the line shows the pass-through glyph.
    expect(node.querySelector('[data-testid="terminal-pass-through-mark"]')).not.toBeNull();

    await act(async () => {
      terminalPassThroughMode.toggle();
    });
    expect(node.querySelector('[data-testid="terminal-pass-through-mark"]')).toBeNull();

    await act(async () => {
      terminalPassThroughMode.toggle();
    });
    expect(node.querySelector('[data-testid="terminal-pass-through-mark"]')).not.toBeNull();
    await act(async () => root.unmount());
  });

  it("turns an armed ctrl plus the next typed key into the chord, and leaves the line alone", async () => {
    const node = document.createElement("div");
    const root = createRoot(node);
    await render(node, root);
    await act(async () => {
      node.querySelector<HTMLElement>('[data-testid="terminal-key-ctrl"]')!.click();
    });
    expect(sent).toEqual([]);
    await act(async () => {
      editor.props!.onChangeText!("c");
    });
    expect(sent.map(terminalData)).toEqual(["\x03"]);
    // The chord put the line back to what it held before the keystroke.
    expect(editor.text).toBe("");
    // The modifier is spent: the same key now types normally.
    await act(async () => {
      editor.text = "c";
      editor.props!.onChangeText!("c");
    });
    expect(editor.text).toBe("c");
    expect(sent.map(terminalData)).toEqual(["\x03"]);
    await act(async () => root.unmount());
  });

  it("takes the spoken words into the line and sends nothing", async () => {
    const node = document.createElement("div");
    const root = createRoot(node);
    await render(node, root);
    await act(async () => {
      editor.text = "cd ";
      editor.props!.onChangeText!("cd ");
    });
    // THOR(speech) P2-16: a held X starts the recognizer, and this line editor is where the words go.
    await act(async () => {
      expect(startSpeechSession()).toBe(true);
    });
    if (!speech.handlers) throw new Error("the line editor did not register with the session");
    await act(async () => {
      speech.handlers!.onPartial({ text: "proj" });
    });
    expect(editor.text).toBe("cd proj");
    await act(async () => {
      speech.handlers!.onResult({ text: "projects" });
    });
    expect(editor.text).toBe("cd projects");
    // Nothing was sent: recognition fills the line, Enter is still the user's decision.
    expect(sent).toEqual([]);
    await act(async () => {
      speech.handlers!.onEnd();
    });
    await act(async () => root.unmount());
  });

  it("submits the whole line to the terminal instead of an agent", async () => {
    const node = document.createElement("div");
    const root = createRoot(node);
    await render(node, root);
    await act(async () => {
      editor.text = "git status";
      editor.props!.onChangeText!("git status");
    });
    await act(async () => {
      node.querySelector<HTMLElement>('[data-testid="terminal-enter"]')!.click();
    });
    expect(sent).toEqual([
      { type: "text", text: "git status" },
      { type: "key", input: { key: "Enter", ctrl: false, shift: false, alt: false } },
    ]);
    expect(sent.map(terminalData).join("")).toBe("git status\r");
    await act(async () => root.unmount());
  });

  it("leaves the pad to the one key host, so a press never lands twice", async () => {
    const node = document.createElement("div");
    const root = createRoot(node);
    await render(node, root);
    // P2-13b: `dual-screen/keys` is the only `subscribeGamepadKey` caller; a second subscription
    // here would both send the terminal key and act on the console for the same press.
    expect(padHandlers.current).toHaveLength(0);
    await act(async () => root.unmount());
  });

  it("keeps the upper terminal's size: the seam only carries keys and text", async () => {
    const node = document.createElement("div");
    const root = createRoot(node);
    await render(node, root);
    await act(async () => {
      editor.text = "echo hi";
      editor.props!.onChangeText!("echo hi");
    });
    expect(sent).toEqual([]);
    // Card R1-12: typing a line resizes nothing, and nothing on this path can resize the upper
    // terminal — the seam carries keys and text and has no resize message.
    expect(Object.keys(terminalSurfaceInput).sort()).toEqual(["register", "sendKey", "sendText"]);
    await act(async () => root.unmount());
  });

  it("stops sending once the terminal's pane is gone", async () => {
    const node = document.createElement("div");
    const root = createRoot(node);
    await render(node, root);
    await act(async () => {
      node.querySelector<HTMLElement>('[data-testid="terminal-key-esc"]')!.click();
    });
    expect(sent).toHaveLength(1);
    release?.();
    release = null;
    await act(async () => {
      node.querySelector<HTMLElement>('[data-testid="terminal-key-esc"]')!.click();
    });
    expect(sent).toHaveLength(1);
    await act(async () => root.unmount());
  });
});
