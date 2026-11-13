import { describe, expect, it, vi } from "vitest";
import { applyThorKeyIntent, type ThorKeyHandlers } from "./apply-intent";
import type { ThorKeyIntent } from "./key-table";

const TERMINAL = { serverId: "srv_1", terminalId: "term_1" };

function createHandlers() {
  return {
    topTab: vi.fn(),
    workspace: vi.fn(),
    bottomTab: vi.fn(),
    previousTopTab: vi.fn(),
    newAgent: vi.fn(),
    focusInput: vi.fn(),
    sendToTop: vi.fn(),
    reminder: vi.fn(),
    dismissKeyboard: vi.fn(),
    dismissOverlay: vi.fn(),
    closeConversation: vi.fn(),
    closeMoreSubpage: vi.fn(),
    browserBack: vi.fn(),
    approvalAllow: vi.fn(),
    approvalDeny: vi.fn(),
    focusMove: vi.fn(),
    focusActivate: vi.fn(),
    terminalKey: vi.fn(),
    toggleTerminalPassThrough: vi.fn(),
  } satisfies ThorKeyHandlers;
}

function calledNames(handlers: ReturnType<typeof createHandlers>): string[] {
  return Object.entries(handlers)
    .filter(([, handler]) => handler.mock.calls.length > 0)
    .map(([name]) => name);
}

describe("applying a key intent", () => {
  const cases: Array<[ThorKeyIntent, string, unknown[]]> = [
    [{ kind: "top-tab", delta: -1 }, "topTab", [-1]],
    [{ kind: "top-tab", delta: 1 }, "topTab", [1]],
    [{ kind: "workspace", delta: -1 }, "workspace", [-1]],
    [{ kind: "workspace", delta: 1 }, "workspace", [1]],
    [{ kind: "bottom-tab", tab: "status" }, "bottomTab", ["status"]],
    [{ kind: "previous-top-tab" }, "previousTopTab", []],
    [{ kind: "new-agent" }, "newAgent", []],
    [{ kind: "focus-input" }, "focusInput", []],
    [{ kind: "send-to-top", source: "focused-row" }, "sendToTop", ["focused-row"]],
    [{ kind: "send-to-top", source: "conversation" }, "sendToTop", ["conversation"]],
    [{ kind: "reminder", delta: -1 }, "reminder", [-1]],
    [{ kind: "reminder", delta: 1 }, "reminder", [1]],
    [{ kind: "dismiss-keyboard" }, "dismissKeyboard", []],
    [{ kind: "dismiss-overlay" }, "dismissOverlay", []],
    [{ kind: "close-conversation" }, "closeConversation", []],
    [{ kind: "close-more-subpage" }, "closeMoreSubpage", []],
    [{ kind: "browser-back" }, "browserBack", []],
    [{ kind: "approval-allow" }, "approvalAllow", []],
    [{ kind: "approval-deny" }, "approvalDeny", []],
    [{ kind: "focus-move", direction: "down" }, "focusMove", ["down"]],
    [{ kind: "focus-activate" }, "focusActivate", []],
    [{ kind: "toggle-terminal-pass-through" }, "toggleTerminalPassThrough", []],
    [
      {
        kind: "terminal-key",
        target: TERMINAL,
        input: { key: "Enter", ctrl: false, shift: false, alt: false },
      },
      "terminalKey",
      [TERMINAL, { key: "Enter", ctrl: false, shift: false, alt: false }],
    ],
  ];

  it.each(cases)("%s reaches only its own handler", (intent, handler, args) => {
    const handlers = createHandlers();
    applyThorKeyIntent(intent, handlers);
    expect(handlers[handler as keyof ThorKeyHandlers]).toHaveBeenCalledWith(...args);
    expect(calledNames(handlers)).toEqual([handler]);
  });

  it("does nothing for a consumed press that has no action", () => {
    const handlers = createHandlers();
    applyThorKeyIntent({ kind: "none" }, handlers);
    expect(calledNames(handlers)).toEqual([]);
  });
});
