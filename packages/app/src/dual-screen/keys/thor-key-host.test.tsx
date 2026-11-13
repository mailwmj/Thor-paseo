/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GamepadKeyEvent } from "../native-contract";

/**
 * The host is a wire: native presses in, store reads at press time, one handler per intent. Every
 * module it reaches is mocked here so the test asserts the wiring, not the upstream screens.
 */
const mocks = vi.hoisted(() => ({
  keyHandler: null as null | ((event: GamepadKeyEvent) => void),
  imeBottomPx: 0,
  approval: null as null | { item: { key: string } },
  overlay: false,
  navigateToWorkspace: vi.fn(),
  revealWorkspaceTab: vi.fn(),
  dispatch: vi.fn(),
  startNewAgent: vi.fn(),
  sendTerminalKey: vi.fn(),
  layouts: {} as Record<string, unknown>,
  listeners: {
    layout: new Set<() => void>(),
    visible: new Set<() => void>(),
    tabs: new Set<() => void>(),
  },
  focusBottomInput: vi.fn(),
  cancelFocusRetry: vi.fn(),
  startSpeech: vi.fn(() => true),
  stopSpeech: vi.fn(),
  focus: {
    focusedId: null as string | null,
    visible: false,
    openOnTopAvailable: false,
    activate: vi.fn(),
    openOnTop: vi.fn(),
  },
  dismissKeyboard: vi.fn(),
  dismissOverlay: vi.fn(),
  respondApproval: vi.fn(),
  setActiveTab: vi.fn(),
  closeConversation: vi.fn(),
  setMoreSubpage: vi.fn(),
  selection: { serverId: "srv_1", workspaceId: "wks_a" } as {
    serverId: string;
    workspaceId: string;
  } | null,
  projects: [
    {
      id: "p1",
      displayName: "one",
      workspaces: [
        { serverId: "srv_1", workspaceId: "wks_a" },
        { serverId: "srv_1", workspaceId: "wks_b" },
      ],
    },
    {
      id: "p2",
      displayName: "two",
      workspaces: [{ serverId: "srv_2", workspaceId: "wks_c" }],
    },
  ],
  tabs: {
    activeTab: "input",
    conversation: null as null | { agentId: string },
    moreSubpage: null as null | string,
  },
}));

vi.mock("../native", () => ({
  subscribeGamepadKey: (handler: (event: GamepadKeyEvent) => void) => {
    mocks.keyHandler = handler;
    return () => {
      mocks.keyHandler = null;
    };
  },
}));

// THOR(speech) P2-16: a held X talks. The session itself is asserted in `speech/speech-session`;
// here it only has to be wired in.
vi.mock("../speech/speech-session", () => ({
  startSpeechSession: mocks.startSpeech,
  stopSpeechSession: mocks.stopSpeech,
}));

vi.mock("../dual-screen-store", () => ({
  useDualScreenStore: { getState: () => ({ ime: { bottomPx: mocks.imeBottomPx } }) },
}));

vi.mock("../console/approval/bottom-approval-store", () => ({
  useBottomApprovalStore: { getState: () => ({ current: mocks.approval }) },
}));

vi.mock("../console/approval/approval-key-actions", () => ({
  approvalKeyActions: {
    respond: (behavior: "allow" | "deny") => mocks.respondApproval(behavior),
  },
}));

vi.mock("../console/console-tab-store", async (importOriginal) => {
  // The tab order and the wrap-around step are the table's own; only the store is driven here.
  const actual = await importOriginal<typeof import("../console/console-tab-store")>();
  return {
    nextConsoleTabId: actual.nextConsoleTabId,
    CONSOLE_TAB_IDS: actual.CONSOLE_TAB_IDS,
    useConsoleTabStore: {
      getState: () => ({
        activeTab: mocks.tabs.activeTab,
        conversation: mocks.tabs.conversation,
        moreSubpage: mocks.tabs.moreSubpage,
        setActiveTab: (tab: string) => {
          mocks.tabs.conversation = null;
          mocks.tabs.moreSubpage = null;
          mocks.setActiveTab(tab);
        },
        closeConversation: () => {
          mocks.tabs.conversation = null;
          mocks.closeConversation();
        },
        setMoreSubpage: (subpage: string | null) => {
          mocks.tabs.moreSubpage = subpage;
          mocks.setMoreSubpage(subpage);
        },
      }),
      subscribe: (listener: () => void) => subscribeTo("tabs", listener),
    },
  };
});

vi.mock("../console/open-new-agent-draft", () => ({
  startNewAgentFromConsole: (selection: unknown) => mocks.startNewAgent(selection),
}));

vi.mock("@/terminal/runtime/terminal-surface-input", () => ({
  terminalSurfaceInput: {
    sendKey: (target: unknown, input: unknown) => mocks.sendTerminalKey(target, input),
  },
}));

vi.mock("../console/workspaces-model", () => ({
  useConsoleWorkspacesModel: () => ({ projects: mocks.projects }),
}));

vi.mock("../shared/instances", () => ({
  sharedRootInstances: { dispatcher: { dispatch: (action: unknown) => mocks.dispatch(action) } },
}));

vi.mock("../shared/visible-workspace", () => ({
  visibleWorkspaceStore: {
    getSnapshot: () => ({ ready: true, selection: mocks.selection }),
    subscribe: (listener: () => void) => subscribeTo("visible", listener),
  },
}));

vi.mock("@/stores/navigation-active-workspace-store", () => ({
  navigateToWorkspace: (input: unknown) => mocks.navigateToWorkspace(input),
}));

vi.mock("@/stores/workspace-layout-store", () => ({
  useWorkspaceLayoutStore: {
    getState: () => ({
      layoutByWorkspace: mocks.layouts,
      getTabDestination: () => null,
    }),
    subscribe: (listener: () => void) => subscribeTo("layout", listener),
  },
  findPaneById: () => null,
}));

vi.mock("@/workspace-tabs/navigation", () => ({
  revealWorkspaceTab: (workspaceKey: string, tabId: string) =>
    mocks.revealWorkspaceTab(workspaceKey, tabId),
}));

vi.mock("@/workspace-tabs/model", () => ({
  buildWorkspaceTabPersistenceKey: (input: { serverId: string; workspaceId: string }) =>
    `${input.serverId}:${input.workspaceId}`,
}));

vi.mock("@/composer/bottom-surface-focus", () => ({
  bottomSurfaceFocus: { focus: () => mocks.focusBottomInput() },
}));

// THOR(smallfix-1): X goes through the editor's retrying entry point, which is what keeps a press
// from being dropped by the IME on a cold session.
vi.mock("../composer/editor-focus", () => ({
  focusBottomEditor: () => mocks.focusBottomInput(),
  cancelBottomEditorFocusRetry: () => mocks.cancelFocusRetry(),
}));

// THOR(ux-11 C): a held A reads the cursor at fire time; this suite drives it instead of the real
// store, which `focus-store.test.ts` owns.
vi.mock("../focus/focus-store", () => ({
  thorFocus: {
    getSnapshot: () => ({
      focusedId: mocks.focus.focusedId,
      visible: mocks.focus.visible,
      ring: null,
    }),
    hasTrap: () => false,
    hasOpenOnTop: () => mocks.focus.openOnTopAvailable,
    activate: () => mocks.focus.activate(),
    openOnTop: () => mocks.focus.openOnTop(),
    move: vi.fn(),
  },
}));

vi.mock("@/keyboard", () => ({
  hasActiveOverlay: () => mocks.overlay,
  dispatchTopOverlayKeyDown: () => mocks.dismissOverlay(),
}));

vi.mock("react-native", () => ({
  Keyboard: { dismiss: () => mocks.dismissKeyboard() },
}));

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

function subscribeTo(store: keyof typeof mocks.listeners, listener: () => void) {
  mocks.listeners[store].add(listener);
  return () => {
    mocks.listeners[store].delete(listener);
  };
}

/** A store change the host observes: what the upper screen (or the lower page) now shows. */
function notify(store: keyof typeof mocks.listeners) {
  for (const listener of mocks.listeners[store]) listener();
}

import { ThorKeyHost } from "./thor-key-host";
import { terminalPassThroughMode } from "./terminal-pass-through-mode";
import { registerThorRowMenu, ROW_MENU_HOLD_MS } from "../console/row-menu";

/** The upper screen's focused tab, as the closed layout store hands it to `resolveBottomComposerTarget`. */
function layoutWithFocusedTab(target: Record<string, unknown>) {
  return {
    root: {
      kind: "pane",
      pane: {
        id: "main",
        tabIds: ["tab_1"],
        focusedTabId: "tab_1",
        tabs: [{ tabId: "tab_1", target, createdAt: 1 }],
      },
    },
    focusedPaneId: "main",
  };
}

const TERMINAL_TAB = { kind: "terminal", terminalId: "term_1" };
const TERMINAL_TARGET = { serverId: "srv_1", terminalId: "term_1" };

function press(keyName: string, action: "down" | "up" = "down", repeatCount = 0) {
  const handler = mocks.keyHandler;
  if (!handler) throw new Error("the host did not subscribe to native key events");
  act(() => {
    handler({
      keyCode: 0,
      keyName,
      action,
      repeatCount,
      window: "bottom",
      deviceName: "test",
      synthetic: false,
    });
  });
}

/** A whole press as a gamepad sends it: down then up. X acts on the up, so a tap needs both. */
function tap(keyName: string) {
  press(keyName, "down");
  press(keyName, "up");
}

/** The host's own log lines from one run, with `dualLog`'s prefix stripped. */
function dualLogLines(calls: unknown[][]): string[] {
  const lines = calls
    .map(([message]) => message)
    .filter((message): message is string => typeof message === "string")
    .filter((message) => message.startsWith("PaseoDual: key "));
  return lines.map((message) => message.slice("PaseoDual: ".length));
}

function resetCalls() {
  for (const spy of [
    mocks.navigateToWorkspace,
    mocks.dispatch,
    mocks.startNewAgent,
    mocks.sendTerminalKey,
    mocks.focusBottomInput,
    mocks.cancelFocusRetry,
    mocks.startSpeech,
    mocks.stopSpeech,
    mocks.dismissKeyboard,
    mocks.dismissOverlay,
    mocks.respondApproval,
    mocks.setActiveTab,
    mocks.closeConversation,
    mocks.setMoreSubpage,
    mocks.focus.activate,
    mocks.focus.openOnTop,
  ]) {
    spy.mockClear();
  }
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  mocks.imeBottomPx = 0;
  mocks.approval = null;
  mocks.overlay = false;
  mocks.tabs.activeTab = "input";
  mocks.tabs.conversation = null;
  mocks.tabs.moreSubpage = null;
  mocks.focus.openOnTopAvailable = false;
  mocks.selection = { serverId: "srv_1", workspaceId: "wks_a" };
  mocks.layouts = {};
  for (const listeners of Object.values(mocks.listeners)) listeners.clear();
  terminalPassThroughMode.reset();
  mocks.focus.focusedId = null;
  mocks.focus.visible = false;
  mocks.focus.activate.mockClear();
  // The real call switches the visible workspace; the next press starts from there.
  mocks.navigateToWorkspace.mockImplementation(
    (input: { serverId: string; workspaceId: string }) => {
      mocks.selection = { serverId: input.serverId, workspaceId: input.workspaceId };
    },
  );
  resetCalls();
  container = document.createElement("div");
  root = createRoot(container);
  act(() => {
    root?.render(<ThorKeyHost />);
  });
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  root = null;
  container = null;
});

/**
 * THOR(ux-11 C): A on a row with a menu is the menu; a tap is still the row's own press. The cursor
 * is driven here rather than through its own store, which has its own suite.
 */
describe("A held on a row", () => {
  afterEach(() => {
    mocks.focus.focusedId = null;
    mocks.focus.visible = false;
    vi.useRealTimers();
  });

  it("opens that row's menu instead of pressing it", () => {
    vi.useFakeTimers();
    mocks.focus.focusedId = "row-with-menu";
    mocks.focus.visible = true;
    const open = vi.fn();
    const unregister = registerThorRowMenu("row-with-menu", open);

    press("BUTTON_A", "down");
    act(() => {
      vi.advanceTimersByTime(ROW_MENU_HOLD_MS);
    });
    expect(open).toHaveBeenCalledTimes(1);
    press("BUTTON_A", "up");

    expect(mocks.focus.activate).not.toHaveBeenCalled();
    unregister();
  });

  it("stays the row's own press when the row has no menu", () => {
    vi.useFakeTimers();
    mocks.focus.focusedId = "row-without-menu";
    mocks.focus.visible = true;

    press("BUTTON_A", "down");
    act(() => {
      vi.advanceTimersByTime(ROW_MENU_HOLD_MS);
    });
    press("BUTTON_A", "up");

    expect(mocks.focus.activate).toHaveBeenCalledTimes(1);
  });
});

describe("gamepad key host", () => {
  it("subscribes to native presses and stops when it unmounts", () => {
    expect(mocks.keyHandler).not.toBeNull();
    act(() => {
      root?.unmount();
    });
    root = null;
    expect(mocks.keyHandler).toBeNull();
  });

  it("moves the upper tab with L1 / R1", () => {
    press("BUTTON_L1");
    press("BUTTON_R1");
    expect(mocks.dispatch.mock.calls.map(([action]) => action)).toEqual([
      { id: "workspace.tab.navigate-relative", scope: "workspace", delta: -1 },
      { id: "workspace.tab.navigate-relative", scope: "workspace", delta: 1 },
    ]);
  });

  it("walks the workspaces in the lower projects tab's order with L2 / R2", () => {
    press("BUTTON_R2");
    expect(mocks.navigateToWorkspace).toHaveBeenLastCalledWith({
      serverId: "srv_1",
      workspaceId: "wks_b",
    });
    press("BUTTON_R2");
    expect(mocks.navigateToWorkspace).toHaveBeenLastCalledWith({
      serverId: "srv_2",
      workspaceId: "wks_c",
    });
    press("BUTTON_L2");
    press("BUTTON_L2");
    expect(mocks.navigateToWorkspace).toHaveBeenLastCalledWith({
      serverId: "srv_1",
      workspaceId: "wks_a",
    });
  });

  it("goes through the same new-agent entry the lower + uses with Start", () => {
    press("BUTTON_START");
    expect(mocks.startNewAgent).toHaveBeenCalledWith({
      serverId: "srv_1",
      workspaceId: "wks_a",
    });
  });

  it("hands Start the empty selection when no workspace is on the upper screen", () => {
    mocks.selection = null;
    press("BUTTON_START");
    // The shared entry opens the workspace picker for the empty selection.
    expect(mocks.startNewAgent).toHaveBeenCalledWith(null);
  });

  it("focuses the lower input with X", () => {
    tap("BUTTON_X");
    expect(mocks.focusBottomInput).toHaveBeenCalledTimes(1);
    expect(mocks.startSpeech).not.toHaveBeenCalled();
  });

  it("holds X into the phone's recognizer once the press is long enough", () => {
    vi.useFakeTimers();
    try {
      press("BUTTON_X", "down");
      // Nothing happens while the press could still be a tap.
      expect(mocks.startSpeech).not.toHaveBeenCalled();
      act(() => {
        vi.advanceTimersByTime(400);
      });
      expect(mocks.startSpeech).toHaveBeenCalledTimes(1);
      expect(mocks.focusBottomInput).not.toHaveBeenCalled();
      press("BUTTON_X", "up");
      expect(mocks.stopSpeech).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not start talking with X held while an approval card is up", () => {
    mocks.approval = { item: { key: "approval_1" } };
    vi.useFakeTimers();
    try {
      press("BUTTON_X", "down");
      act(() => {
        vi.advanceTimersByTime(400);
      });
      expect(mocks.startSpeech).not.toHaveBeenCalled();
      press("BUTTON_X", "up");
      expect(mocks.stopSpeech).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("opens the focused row on the upper screen with Y", () => {
    mocks.focus.focusedId = "reminder-1";
    mocks.focus.visible = true;
    mocks.focus.openOnTopAvailable = true;
    press("BUTTON_Y");
    expect(mocks.focus.openOnTop).toHaveBeenCalledTimes(1);
    expect(mocks.setActiveTab).not.toHaveBeenCalled();
  });

  it("does nothing with Y on a row that has no open-on-top action", () => {
    mocks.focus.focusedId = "console-input-more-reminders";
    mocks.focus.visible = true;
    press("BUTTON_Y");
    expect(mocks.focus.openOnTop).not.toHaveBeenCalled();
    expect(mocks.setActiveTab).not.toHaveBeenCalled();
  });

  it("walks the lower tab bar with the cross's left and right", () => {
    mocks.tabs.activeTab = "input";
    press("DPAD_RIGHT");
    expect(mocks.setActiveTab).toHaveBeenCalledWith("projects");
    mocks.tabs.activeTab = "more";
    press("DPAD_LEFT");
    expect(mocks.setActiveTab).toHaveBeenLastCalledWith("usage");
    // ↑ ↓ are still the cursor's, not the bar's.
    press("DPAD_UP");
    expect(mocks.setActiveTab).toHaveBeenCalledTimes(2);
  });

  it("logs a held direction once, not once per repeat (P2-30)", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    let lines: string[];
    try {
      // Native repeats a held hat direction as a fresh DOWN with repeatCount 0, so every repeat
      // looks like a new press to the filter above. The line that says something new is the one
      // that differs from the one before it.
      press("DPAD_DOWN");
      press("DPAD_DOWN");
      press("DPAD_DOWN");
      press("DPAD_DOWN", "up");
      press("DPAD_DOWN");
      lines = dualLogLines(log.mock.calls);
    } finally {
      log.mockRestore();
    }

    expect(lines).toEqual([
      "key DPAD_DOWN down window=bottom device=test",
      "key DPAD_DOWN up window=bottom device=test",
      "key DPAD_DOWN down window=bottom device=test",
    ]);
  });

  it("dismisses the keyboard before anything else with B", () => {
    mocks.imeBottomPx = 120;
    press("BUTTON_B");
    expect(mocks.dismissKeyboard).toHaveBeenCalledTimes(1);
    expect(mocks.cancelFocusRetry).toHaveBeenCalledTimes(1);
    expect(mocks.dismissOverlay).not.toHaveBeenCalled();
  });

  it("closes the topmost overlay with B once the keyboard is down", () => {
    mocks.overlay = true;
    press("BUTTON_B");
    expect(mocks.dismissOverlay).toHaveBeenCalledTimes(1);
    expect(mocks.dismissKeyboard).not.toHaveBeenCalled();
  });

  it("walks back a page at a time with B", () => {
    mocks.tabs.conversation = { agentId: "agt_1" };
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    press("BUTTON_B");
    expect(mocks.closeConversation).toHaveBeenCalledTimes(1);
    expect(mocks.tabs.conversation).toBeNull();
    // THOR(smallfix-1): the one-frame flash on the device happened on this press, so the close has
    // to leave a timestamp to line up with the snapshot and IME lines.
    expect(log).toHaveBeenCalledWith("PaseoDual: conversation close from bottom back key");
    log.mockRestore();

    mocks.tabs.moreSubpage = "git";
    press("BUTTON_B");
    expect(mocks.setMoreSubpage).toHaveBeenCalledWith(null);
  });

  it("swallows B on the input tab instead of doing something else", () => {
    press("BUTTON_B");
    expect(mocks.dismissKeyboard).not.toHaveBeenCalled();
    expect(mocks.dismissOverlay).not.toHaveBeenCalled();
    expect(mocks.navigateToWorkspace).not.toHaveBeenCalled();
    expect(mocks.dispatch).not.toHaveBeenCalled();
  });

  it("answers the approval card with A and B, and nothing else moves the upper screen", () => {
    mocks.approval = { item: { key: "perm_1" } };
    mocks.layouts = { "srv_1:wks_a": layoutWithFocusedTab(TERMINAL_TAB) };
    press("BUTTON_A");
    press("BUTTON_B");
    press("BUTTON_R1");
    press("BUTTON_R2");
    press("BUTTON_START");
    expect(mocks.respondApproval.mock.calls).toEqual([["allow"], ["deny"]]);
    expect(mocks.dispatch).not.toHaveBeenCalled();
    expect(mocks.navigateToWorkspace).not.toHaveBeenCalled();
    expect(mocks.startNewAgent).not.toHaveBeenCalled();
    // A card on top of a terminal still owns A and B.
    expect(mocks.sendTerminalKey).not.toHaveBeenCalled();
  });

  it("keeps the navigation keys inert while an overlay is open", () => {
    mocks.overlay = true;
    press("BUTTON_L1");
    press("BUTTON_R1");
    press("BUTTON_L2");
    press("BUTTON_R2");
    press("BUTTON_SELECT");
    press("BUTTON_START");
    tap("BUTTON_X");
    press("BUTTON_Y");
    expect(mocks.dispatch).not.toHaveBeenCalled();
    expect(mocks.navigateToWorkspace).not.toHaveBeenCalled();
    expect(mocks.focusBottomInput).not.toHaveBeenCalled();
  });

  it("types into the upper terminal with the face buttons while it holds the editor", () => {
    mocks.layouts = { "srv_1:wks_a": layoutWithFocusedTab(TERMINAL_TAB) };
    press("BUTTON_A");
    press("BUTTON_Y");
    expect(mocks.sendTerminalKey.mock.calls).toEqual([
      [TERMINAL_TARGET, { key: "Enter", ctrl: false, shift: false, alt: false }],
      [TERMINAL_TARGET, { key: "c", ctrl: true, shift: false, alt: false }],
    ]);
  });

  it("sends only Esc on B over a terminal: no keyboard, no page, no workspace", () => {
    mocks.layouts = { "srv_1:wks_a": layoutWithFocusedTab(TERMINAL_TAB) };
    mocks.imeBottomPx = 120;
    press("BUTTON_B");
    expect(mocks.sendTerminalKey).toHaveBeenCalledTimes(1);
    expect(mocks.sendTerminalKey).toHaveBeenCalledWith(TERMINAL_TARGET, {
      key: "Escape",
      ctrl: false,
      shift: false,
      alt: false,
    });
    expect(mocks.dismissKeyboard).not.toHaveBeenCalled();
    expect(mocks.dismissOverlay).not.toHaveBeenCalled();
    expect(mocks.closeConversation).not.toHaveBeenCalled();
    expect(mocks.navigateToWorkspace).not.toHaveBeenCalled();
  });

  it("still switches the upper tab with L1 over a terminal", () => {
    mocks.layouts = { "srv_1:wks_a": layoutWithFocusedTab(TERMINAL_TAB) };
    press("BUTTON_L1");
    expect(mocks.dispatch).toHaveBeenCalledWith({
      id: "workspace.tab.navigate-relative",
      scope: "workspace",
      delta: -1,
    });
    expect(mocks.sendTerminalKey).not.toHaveBeenCalled();
  });

  it("gives B back to the lower screen once L3 muted the pass-through", () => {
    mocks.layouts = { "srv_1:wks_a": layoutWithFocusedTab(TERMINAL_TAB) };
    press("BUTTON_THUMBL");
    expect(mocks.sendTerminalKey).not.toHaveBeenCalled();
    mocks.tabs.conversation = { agentId: "agt_1" };
    press("BUTTON_B");
    expect(mocks.sendTerminalKey).not.toHaveBeenCalled();
    expect(mocks.closeConversation).toHaveBeenCalledTimes(1);
    // A second L3 brings the pass-through back.
    press("BUTTON_THUMBL");
    press("BUTTON_B");
    expect(mocks.sendTerminalKey).toHaveBeenCalledWith(TERMINAL_TARGET, {
      key: "Escape",
      ctrl: false,
      shift: false,
      alt: false,
    });
  });

  it("starts the next terminal from the default even after L3 muted this one", () => {
    mocks.layouts = { "srv_1:wks_a": layoutWithFocusedTab(TERMINAL_TAB) };
    press("BUTTON_THUMBL");
    // The upper screen leaves the terminal, then comes back to it.
    mocks.layouts = { "srv_1:wks_a": layoutWithFocusedTab({ kind: "agent", agentId: "agt_1" }) };
    act(() => notify("layout"));
    mocks.layouts = { "srv_1:wks_a": layoutWithFocusedTab(TERMINAL_TAB) };
    act(() => notify("layout"));
    press("BUTTON_A");
    expect(mocks.sendTerminalKey).toHaveBeenCalledWith(TERMINAL_TARGET, {
      key: "Enter",
      ctrl: false,
      shift: false,
      alt: false,
    });
  });

  it("ignores key ups, repeats and controls this card does not use", () => {
    press("BUTTON_R1", "up");
    press("BUTTON_R1", "down", 2);
    press("DPAD_UP");
    expect(mocks.dispatch).not.toHaveBeenCalled();
  });
});
