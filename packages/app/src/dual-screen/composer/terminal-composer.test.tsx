/** @vitest-environment jsdom */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { encodeTerminalKeyInput } from "@getpaseo/protocol/terminal-key-input";
import type { GamepadKeyEvent } from "@/dual-screen/native-contract";
import { ComposerEditingSession } from "@/composer/editing-session";
import type { ComposerSendFeedback } from "@/composer/submit";
import type { MessagePayload } from "@/composer/types";
import { terminalSurfaceInput } from "@/terminal/runtime/terminal-surface-input";

interface ComposerStubProps {
  textSource: { getSnapshot: () => string };
  onChangeText: (text: string) => void;
  onSubmitMessage: (payload: MessagePayload) => Promise<void>;
  onSendStart?: ComposerSendFeedback;
  editingSession: ComposerEditingSession;
  /** S-11: the pass-through mark the editor draws in front of the text column. */
  inputLeading?: React.ReactNode;
}

const composerProps = vi.hoisted(() => ({ current: null as ComposerStubProps | null }));
vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
vi.mock("@/composer", () => ({
  Composer: (props: ComposerStubProps) => {
    composerProps.current = props;
    return <div data-testid="terminal-editor" />;
  },
}));

/** Subscriptions the composer must not make any more (P2-13b). */
const padHandlers = vi.hoisted(() => ({ current: [] as ((event: GamepadKeyEvent) => void)[] }));
vi.mock("@/dual-screen/native", () => ({
  subscribeGamepadKey: (handler: (event: GamepadKeyEvent) => void) => {
    padHandlers.current.push(handler);
    return () => {
      padHandlers.current = padHandlers.current.filter((entry) => entry !== handler);
    };
  },
}));

import { terminalPassThroughMode } from "../keys/terminal-pass-through-mode";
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

function render(
  node: HTMLElement,
  root: Root,
  props: { compact: boolean; surfaceHeight?: number },
) {
  return act(async () => {
    root.render(
      <TerminalComposer
        serverId="host"
        terminalId="term-1"
        tabId="tab-1"
        session={new ComposerEditingSession()}
        compact={props.compact}
        surfaceHeight={props.surfaceHeight}
      />,
    );
  });
}

describe("lower terminal composer", () => {
  beforeEach(() => {
    sent.length = 0;
    composerProps.current = null;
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
    await render(node, root, { compact: true });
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
    await render(node, root, { compact: true });
    // L3 starts on: the pad owns the terminal, so the editor shows the pass-through glyph.
    expect(composerProps.current!.inputLeading).toBeTruthy();

    await act(async () => {
      terminalPassThroughMode.toggle();
    });
    expect(composerProps.current!.inputLeading).toBeUndefined();

    await act(async () => {
      terminalPassThroughMode.toggle();
    });
    expect(composerProps.current!.inputLeading).toBeTruthy();
    await act(async () => root.unmount());
  });

  it("turns an armed ctrl plus the next typed key into the chord, and leaves the line alone", async () => {
    const node = document.createElement("div");
    const root = createRoot(node);
    await render(node, root, { compact: true });
    await act(async () => {
      node.querySelector<HTMLElement>('[data-testid="terminal-key-ctrl"]')!.click();
    });
    expect(sent).toEqual([]);
    await act(async () => {
      composerProps.current!.onChangeText("c");
    });
    expect(sent.map(terminalData)).toEqual(["\x03"]);
    expect(composerProps.current!.textSource.getSnapshot()).toBe("");
    // The modifier is spent: the same key now types normally.
    await act(async () => {
      composerProps.current!.onChangeText("c");
    });
    expect(composerProps.current!.textSource.getSnapshot()).toBe("c");
    expect(sent.map(terminalData)).toEqual(["\x03"]);
    await act(async () => root.unmount());
  });

  it("submits the whole line to the terminal instead of an agent", async () => {
    const node = document.createElement("div");
    const root = createRoot(node);
    await render(node, root, { compact: true });
    await act(async () => {
      composerProps.current!.onChangeText("git status");
    });
    await act(async () => {
      await composerProps.current!.onSubmitMessage({
        text: "git status",
        attachments: [],
        cwd: "",
      });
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
    await render(node, root, { compact: true });
    // P2-13b: `dual-screen/keys` is the only `subscribeGamepadKey` caller; a second subscription
    // here would both send the terminal key and act on the console for the same press.
    expect(padHandlers.current).toHaveLength(0);
    await act(async () => root.unmount());
  });

  it("keeps the upper terminal's size: a lower-screen layout change sends nothing", async () => {
    const node = document.createElement("div");
    const root = createRoot(node);
    await render(node, root, { compact: true, surfaceHeight: 468 });
    await act(async () => {
      composerProps.current!.onChangeText("echo hi");
    });
    const before = [...sent];
    await render(node, root, { compact: false, surfaceHeight: 800 });
    await render(node, root, { compact: true, surfaceHeight: 200 });
    expect(sent).toEqual(before);
    // Nothing on this path can resize the upper terminal: the seam only carries keys and text.
    expect(Object.keys(terminalSurfaceInput).sort()).toEqual(["register", "sendKey", "sendText"]);
    await act(async () => root.unmount());
  });

  it("stops sending once the terminal's pane is gone", async () => {
    const node = document.createElement("div");
    const root = createRoot(node);
    await render(node, root, { compact: true });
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
