import { describe, expect, it, vi } from "vitest";
import { applyThorKeyIntent, type ThorKeyHandlers } from "./apply-intent";
import type { ThorKeyIntent } from "./key-table";

function createHandlers() {
  return {
    topTab: vi.fn(),
    workspace: vi.fn(),
    previousTopTab: vi.fn(),
    newAgent: vi.fn(),
    focusInput: vi.fn(),
    backToInput: vi.fn(),
    dismissKeyboard: vi.fn(),
    dismissOverlay: vi.fn(),
    closeConversation: vi.fn(),
    closeMoreSubpage: vi.fn(),
    approvalAllow: vi.fn(),
    approvalDeny: vi.fn(),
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
    [{ kind: "previous-top-tab" }, "previousTopTab", []],
    [{ kind: "new-agent" }, "newAgent", []],
    [{ kind: "focus-input" }, "focusInput", []],
    [{ kind: "back-to-input" }, "backToInput", []],
    [{ kind: "dismiss-keyboard" }, "dismissKeyboard", []],
    [{ kind: "dismiss-overlay" }, "dismissOverlay", []],
    [{ kind: "close-conversation" }, "closeConversation", []],
    [{ kind: "close-more-subpage" }, "closeMoreSubpage", []],
    [{ kind: "approval-allow" }, "approvalAllow", []],
    [{ kind: "approval-deny" }, "approvalDeny", []],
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
