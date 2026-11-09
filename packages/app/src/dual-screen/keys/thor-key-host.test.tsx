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
  openNewAgentDraft: vi.fn(),
  focusBottomInput: vi.fn(),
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

vi.mock("../console/console-tab-store", () => ({
  useConsoleTabStore: {
    getState: () => ({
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
  },
}));

vi.mock("../console/open-new-agent-draft", () => ({
  openNewAgentDraft: (selection: unknown) => mocks.openNewAgentDraft(selection),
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
    subscribe: () => () => {},
  },
}));

vi.mock("@/stores/navigation-active-workspace-store", () => ({
  navigateToWorkspace: (input: unknown) => mocks.navigateToWorkspace(input),
}));

vi.mock("@/stores/workspace-layout-store", () => ({
  useWorkspaceLayoutStore: {
    getState: () => ({
      layoutByWorkspace: {},
      getTabDestination: () => null,
    }),
    subscribe: () => () => {},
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

vi.mock("@/keyboard", () => ({
  hasActiveOverlay: () => mocks.overlay,
  dispatchTopOverlayKeyDown: () => mocks.dismissOverlay(),
}));

vi.mock("react-native", () => ({
  Keyboard: { dismiss: () => mocks.dismissKeyboard() },
}));

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

import { ThorKeyHost } from "./thor-key-host";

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

function resetCalls() {
  for (const spy of [
    mocks.navigateToWorkspace,
    mocks.dispatch,
    mocks.openNewAgentDraft,
    mocks.focusBottomInput,
    mocks.dismissKeyboard,
    mocks.dismissOverlay,
    mocks.respondApproval,
    mocks.setActiveTab,
    mocks.closeConversation,
    mocks.setMoreSubpage,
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
  mocks.tabs.conversation = null;
  mocks.tabs.moreSubpage = null;
  mocks.selection = { serverId: "srv_1", workspaceId: "wks_a" };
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

  it("opens the same draft tab the lower + opens with Start", () => {
    press("BUTTON_START");
    expect(mocks.openNewAgentDraft).toHaveBeenCalledWith({
      serverId: "srv_1",
      workspaceId: "wks_a",
    });
    expect(mocks.setActiveTab).toHaveBeenCalledWith("input");
  });

  it("focuses the lower input with X", () => {
    press("BUTTON_X");
    expect(mocks.focusBottomInput).toHaveBeenCalledTimes(1);
  });

  it("returns the lower screen to input with Y, closing the page it was on", () => {
    mocks.tabs.conversation = { agentId: "agt_1" };
    press("BUTTON_Y");
    expect(mocks.tabs.conversation).toBeNull();
    expect(mocks.setActiveTab).toHaveBeenCalledWith("input");
  });

  it("dismisses the keyboard before anything else with B", () => {
    mocks.imeBottomPx = 120;
    press("BUTTON_B");
    expect(mocks.dismissKeyboard).toHaveBeenCalledTimes(1);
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
    press("BUTTON_B");
    expect(mocks.closeConversation).toHaveBeenCalledTimes(1);
    expect(mocks.tabs.conversation).toBeNull();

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
    press("BUTTON_A");
    press("BUTTON_B");
    press("BUTTON_R1");
    press("BUTTON_R2");
    press("BUTTON_START");
    expect(mocks.respondApproval.mock.calls).toEqual([["allow"], ["deny"]]);
    expect(mocks.dispatch).not.toHaveBeenCalled();
    expect(mocks.navigateToWorkspace).not.toHaveBeenCalled();
    expect(mocks.openNewAgentDraft).not.toHaveBeenCalled();
  });

  it("keeps the navigation keys inert while an overlay is open", () => {
    mocks.overlay = true;
    press("BUTTON_L1");
    press("BUTTON_R1");
    press("BUTTON_L2");
    press("BUTTON_R2");
    press("BUTTON_SELECT");
    press("BUTTON_START");
    press("BUTTON_X");
    press("BUTTON_Y");
    expect(mocks.dispatch).not.toHaveBeenCalled();
    expect(mocks.navigateToWorkspace).not.toHaveBeenCalled();
    expect(mocks.focusBottomInput).not.toHaveBeenCalled();
  });

  it("ignores key ups, repeats and controls this card does not use", () => {
    press("BUTTON_R1", "up");
    press("BUTTON_R1", "down", 2);
    press("DPAD_UP");
    expect(mocks.dispatch).not.toHaveBeenCalled();
  });
});
