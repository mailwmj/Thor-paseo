/** @vitest-environment jsdom */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DaemonClient } from "@getpaseo/client/internal/daemon-client";
import type { Agent, SessionState } from "@/stores/session-store";
import type { PendingPermission } from "@/types/shared";
import { useSessionStore } from "@/stores/session-store";
import { useDualScreenStore } from "@/dual-screen/dual-screen-store";
import { permissionIdentity } from "@/agent-stream/permission-request-controller";
import { getQuestionFormDraft } from "@/components/question-form-card-draft-cache";
import { PendingPermissionCards } from "@/agent-stream/pending-permission-cards";
import { ConsoleShell } from "../console-shell";
import { findPaneById, useWorkspaceLayoutStore } from "@/stores/workspace-layout-store";
import { restoreApprovalTab } from "./approval-takeover-navigation";
import { visibleWorkspaceStore } from "../../shared/visible-workspace";
import { useApprovalTakeoverSelection } from "@/agent-stream/approval-takeover-selection";

const navigation = vi.hoisted(() => ({ agent: vi.fn(), workspace: vi.fn() }));
vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
// The Git tab behind the shell has its own suite; the real Changes surface needs a full theme.
vi.mock("@/git/diff-pane", () => ({ ControlledChangesSurface: () => null }));

vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/dual-top-clean", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/dual-top-clean")>()),
  getIsThorDualActive: () => {
    const dual = useDualScreenStore.getState().dual;
    return dual.surfaceVisible && dual.displayOn && dual.foreground;
  },
  useIsThorDualActive: () =>
    useDualScreenStore(
      (state) => state.dual.surfaceVisible && state.dual.displayOn && state.dual.foreground,
    ),
}));
vi.mock("react-native-draggable-flatlist", () => ({
  NestableScrollContainer: ({ children }: { children?: React.ReactNode }) => children,
  NestableDraggableFlatList: () => null,
  ScaleDecorator: ({ children }: { children?: React.ReactNode }) => children,
  OpacityDecorator: ({ children }: { children?: React.ReactNode }) => children,
  ShadowDecorator: ({ children }: { children?: React.ReactNode }) => children,
  useDraggableFlatListContext: () => ({ activeKey: null }),
}));
// Each tab content has its own suite. Mounting them here would drag the upstream screens (and the
// packages their comboboxes need) into this graph, which the unit environment cannot parse; the
// takeover only needs the shell around the content.
vi.mock("@/dual-screen/console/tabs/status-tab", () => ({ ConsoleStatusTab: () => null }));
vi.mock("@/dual-screen/console/tabs/usage-tab", () => ({ ConsoleUsageTab: () => null }));
vi.mock("@/dual-screen/console/tabs/more-tab", () => ({ ConsoleMoreTab: () => null }));
vi.mock("@/runtime/host-runtime", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/runtime/host-runtime")>()),
  useHostRuntimeClient: (serverId: string) =>
    useSessionStore((state) => state.sessions[serverId]?.client ?? null),
}));
vi.mock("@/components/markdown/renderer", () => ({
  MarkdownRenderer: ({ text }: { text: string }) => <span>{text}</span>,
}));
vi.mock("@/utils/navigate-to-agent", () => ({ navigateToAgent: navigation.agent }));
vi.mock("@/stores/navigation-active-workspace-store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/stores/navigation-active-workspace-store")>()),
  navigateToWorkspace: navigation.workspace,
}));

const permission: PendingPermission = {
  key: "agent:request",
  agentId: "agent",
  request: {
    id: "request",
    provider: "claude",
    kind: "tool",
    name: "bash",
    title: "Run command",
    actions: [{ id: "allow", label: "Allow", behavior: "allow" }],
  },
};
const agent = {
  id: "agent",
  serverId: "server",
  title: "Agent",
  status: "running",
  pendingPermissions: [permission.request],
  attentionReason: "permission",
  requiresAttention: true,
  updatedAt: new Date(),
  lastActivityAt: null,
} as unknown as Agent;
const EMPTY: PendingPermission[] = [];
function Upper({ serverId = "server" }: { serverId?: string }) {
  const session = useSessionStore((state) => state.sessions[serverId]);
  const permissions = session ? [...session.pendingPermissions.values()] : EMPTY;
  return (
    <PendingPermissionCards
      permissions={permissions}
      client={session?.client ?? null}
      serverId={serverId}
    />
  );
}
function toggle(sequence: number, active: boolean) {
  useDualScreenStore.getState().applySnapshot({
    sequence,
    reason: "test",
    dual: {
      surfaceMounted: true,
      surfaceVisible: active,
      displayOn: true,
      foreground: true,
      displayId: 1,
      generation: 1,
      reason: "test",
    },
    metrics: null,
    ime: { generation: 1, bottomPx: 0, densityDpi: 160 },
  });
}
function installSession(client: DaemonClient, background = false) {
  const currentAgent = { ...agent, background };
  const session = {
    serverId: "server",
    client,
    pendingPermissions: new Map([[permission.key, permission]]),
    agents: new Map([[agent.id, currentAgent]]),
    agentDetails: new Map(),
    workspaces: new Map(),
  } as unknown as SessionState;
  useSessionStore.setState({ sessions: { server: session } });
}

describe("approval takeover lifecycle", () => {
  let top: HTMLDivElement;
  let bottom: HTMLDivElement;
  let topRoot: Root;
  let bottomRoot: Root;
  beforeEach(() => {
    top = document.createElement("div");
    bottom = document.createElement("div");
    document.body.append(top, bottom);
    topRoot = createRoot(top);
    bottomRoot = createRoot(bottom);
    useDualScreenStore.getState().reset();
    navigation.agent.mockReset();
    navigation.workspace.mockReset();
  });
  afterEach(() => {
    act(() => {
      topRoot.unmount();
      bottomRoot.unmount();
      useSessionStore.setState({ sessions: {} });
      useDualScreenStore.getState().reset();
    });
    top.remove();
    bottom.remove();
  });
  it("shares a submission through suspension, exposes its failure, retries, and removes the reminder", async () => {
    let reject: (error: Error) => void = () => {};
    const client = {
      respondToPermissionAndWait: vi
        .fn()
        .mockImplementationOnce(
          () =>
            new Promise((_, fail) => {
              reject = fail;
            }),
        )
        .mockImplementationOnce(async () => {
          useSessionStore.getState().setPendingPermissions("server", new Map());
        }),
    } as unknown as DaemonClient;
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    installSession(client);
    act(() => {
      topRoot.render(<Upper />);
      bottomRoot.render(<ConsoleShell />);
    });
    expect(top.querySelector('[data-testid="permission-request-action-allow"]')).not.toBeNull();
    expect(bottom.querySelector('[data-testid="home-reminder-row-server:agent"]')).not.toBeNull();
    act(() => toggle(1, true));
    expect(top.querySelector('[data-testid="permission-request-action-allow"]')).toBeNull();
    const allow = bottom.querySelector(
      '[data-testid="permission-request-action-allow"]',
    ) as HTMLElement;
    expect(allow).not.toBeNull();
    await act(async () => {
      allow.click();
      await Promise.resolve();
    });
    act(() => toggle(2, false));
    const upperAllow = top.querySelector(
      '[data-testid="permission-request-action-allow"]',
    ) as HTMLButtonElement;
    expect(upperAllow.disabled).toBe(true);
    act(() => upperAllow.click());
    expect(client.respondToPermissionAndWait).toHaveBeenCalledTimes(1);
    await act(async () => {
      reject(new Error("offline"));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(top.querySelector('[data-testid="permission-response-error"]')).not.toBeNull();
    act(() => toggle(3, true));
    expect(bottom.querySelector('[data-testid="permission-response-error"]')).not.toBeNull();
    expect(top.querySelector('[data-testid="permission-response-error"]')).not.toBeNull();
    await act(async () => {
      (
        bottom.querySelector('[data-testid="permission-request-action-allow"]') as HTMLElement
      ).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(client.respondToPermissionAndWait).toHaveBeenCalledTimes(2);
    expect(bottom.querySelector('[data-testid="approval-takeover"]')).toBeNull();
    expect(bottom.querySelector('[data-testid="home-reminder-row-server:agent"]')).toBeNull();
    errorSpy.mockRestore();
  });
  it("leaves a background agent request actionable only on the upper screen", () => {
    installSession({} as DaemonClient, true);
    act(() => {
      topRoot.render(<Upper />);
      bottomRoot.render(<ConsoleShell />);
      toggle(1, true);
    });
    expect(top.querySelectorAll('[data-testid="permission-request-action-allow"]')).toHaveLength(1);
    expect(bottom.querySelector('[data-testid="approval-takeover"]')).toBeNull();
  });
  it("queues identical keys from two hosts without displacing the current request", async () => {
    const first = {
      respondToPermissionAndWait: vi.fn(async () =>
        useSessionStore.getState().setPendingPermissions("server", new Map()),
      ),
    } as unknown as DaemonClient;
    const second = {
      respondToPermissionAndWait: vi.fn(async () =>
        useSessionStore.getState().setPendingPermissions("server2", new Map()),
      ),
    } as unknown as DaemonClient;
    installSession(first);
    act(() => {
      topRoot.render(
        <>
          <Upper />
          <Upper serverId="server2" />
        </>,
      );
      bottomRoot.render(<ConsoleShell />);
      toggle(1, true);
    });
    const firstSession = useSessionStore.getState().sessions.server;
    const secondAgent = { ...agent, serverId: "server2", title: "Second agent" };
    act(() =>
      useSessionStore.setState({
        sessions: {
          ...useSessionStore.getState().sessions,
          server2: {
            ...firstSession,
            serverId: "server2",
            client: second,
            agents: new Map([[agent.id, secondAgent]]),
            pendingPermissions: new Map([[permission.key, permission]]),
          },
        },
      }),
    );
    expect(bottom.querySelector('[data-testid="approval-takeover-title"]')?.textContent).toBe(
      "Agent",
    );
    expect(top.querySelectorAll('[data-testid="permission-request-action-allow"]')).toHaveLength(1);
    await act(async () => {
      (
        bottom.querySelector('[data-testid="permission-request-action-allow"]') as HTMLElement
      ).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(bottom.querySelector('[data-testid="approval-takeover-title"]')?.textContent).toBe(
      "Second agent",
    );
    await act(async () => {
      (
        bottom.querySelector('[data-testid="permission-request-action-allow"]') as HTMLElement
      ).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(first.respondToPermissionAndWait).toHaveBeenCalledTimes(1);
    expect(second.respondToPermissionAndWait).toHaveBeenCalledTimes(1);
  });

  it("preserves the question answer when the real surface switches screens", () => {
    const question: PendingPermission = {
      key: "agent:question",
      agentId: "agent",
      request: {
        id: "question",
        provider: "claude",
        name: "AskUserQuestion",
        kind: "question",
        input: {
          questions: [
            {
              question: "Pick one",
              header: "Pick",
              options: [{ label: "Alpha" }, { label: "Beta" }],
              multiSelect: false,
            },
          ],
        },
      },
    };
    installSession({} as DaemonClient);
    useSessionStore.getState().setPendingPermissions("server", new Map([[question.key, question]]));
    act(() => {
      topRoot.render(<Upper />);
      bottomRoot.render(<ConsoleShell />);
      toggle(1, true);
    });
    const bottomAlpha = bottom.querySelector('[aria-label="Alpha"]') as HTMLElement;
    expect(bottomAlpha).not.toBeNull();
    act(() => bottomAlpha.click());
    act(() => toggle(2, false));
    expect(top.querySelector('[aria-label="Alpha"]')?.getAttribute("aria-checked")).toBe("true");
    act(() => (top.querySelector('[aria-label="Beta"]') as HTMLElement).click());
    act(() => toggle(3, true));
    expect(bottom.querySelector('[aria-label="Beta"]')?.getAttribute("aria-checked")).toBe("true");
    act(() => useSessionStore.getState().setPendingPermissions("server", new Map()));
    expect(getQuestionFormDraft(permissionIdentity("server", question.key)).selections).toEqual({});
  });
  it("restores the captured tab in its pane and leaves the current tab when it was closed", () => {
    const workspaceKey = "server:restore-test";
    const selection = { serverId: "server", workspaceId: "restore-test" };
    const store = useWorkspaceLayoutStore.getState();
    const first = store.openTab({ workspaceKey, target: { kind: "pull_request" }, intent: "new" })!;
    const second = store.openTab({
      workspaceKey,
      target: { kind: "pull_request" },
      intent: "new",
    })!;
    expect(first).not.toBe(second);
    const paneId = useWorkspaceLayoutStore.getState().layoutByWorkspace[workspaceKey].focusedPaneId;
    store.focusTab(workspaceKey, second);
    restoreApprovalTab(selection, first, paneId);
    let layout = useWorkspaceLayoutStore.getState().layoutByWorkspace[workspaceKey];
    expect(findPaneById(layout.root, paneId)?.focusedTabId).toBe(first);
    store.closeTab(workspaceKey, first);
    store.focusTab(workspaceKey, second);
    restoreApprovalTab(selection, first, paneId);
    layout = useWorkspaceLayoutStore.getState().layoutByWorkspace[workspaceKey];
    expect(findPaneById(layout.root, paneId)?.focusedTabId).toBe(second);
  });
  it("restores the original tab after consecutive approvals using the real host and layout store", () => {
    const workspaceKey = "server:integration-restore";
    const store = useWorkspaceLayoutStore.getState();
    const original = store.openTab({
      workspaceKey,
      target: { kind: "pull_request" },
      intent: "new",
    })!;
    store.focusTab(workspaceKey, original);
    installSession({} as DaemonClient);
    const session = useSessionStore.getState().sessions.server;
    act(() =>
      useSessionStore.setState({
        sessions: {
          server: {
            ...session,
            agents: new Map([[agent.id, { ...agent, workspaceId: "integration-restore" }]]),
          },
        },
      }),
    );
    const unpublish = visibleWorkspaceStore.publish({
      selection: { serverId: "server", workspaceId: "integration-restore" },
      ready: true,
    });
    navigation.agent.mockImplementation(({ agentId }: { agentId: string }) => {
      const tabId = store.openTab({
        workspaceKey,
        target: { kind: "agent", agentId },
        intent: "reveal",
      });
      if (tabId) store.focusTab(workspaceKey, tabId);
    });
    act(() => {
      topRoot.render(<Upper />);
      bottomRoot.render(<ConsoleShell />);
      toggle(1, true);
    });
    const second: PendingPermission = {
      ...permission,
      key: "agent:second",
      request: { ...permission.request, id: "second" },
    };
    act(() =>
      useSessionStore.getState().setPendingPermissions(
        "server",
        new Map([
          [permission.key, permission],
          [second.key, second],
        ]),
      ),
    );
    act(() => toggle(2, false));
    act(() =>
      useSessionStore.getState().setPendingPermissions("server", new Map([[second.key, second]])),
    );
    expect(navigation.agent).toHaveBeenCalledTimes(1);
    expect(navigation.workspace).not.toHaveBeenCalled();
    act(() => toggle(3, true));
    expect(navigation.agent).toHaveBeenCalledTimes(2);
    act(() => useSessionStore.getState().setPendingPermissions("server", new Map()));
    const layout = useWorkspaceLayoutStore.getState().layoutByWorkspace[workspaceKey];
    expect(findPaneById(layout.root, layout.focusedPaneId)?.focusedTabId).toBe(original);
    expect(navigation.workspace).toHaveBeenCalled();
    act(unpublish);
  });

  it("does not restore after the user selects a tab before navigation lands", () => {
    const workspaceKey = "server:integration-user-choice";
    const store = useWorkspaceLayoutStore.getState();
    const original = store.openTab({
      workspaceKey,
      target: { kind: "pull_request" },
      intent: "new",
    })!;
    const userTab = store.openTab({
      workspaceKey,
      target: { kind: "pull_request" },
      intent: "new",
    })!;
    store.focusTab(workspaceKey, original);
    installSession({} as DaemonClient);
    const unpublish = visibleWorkspaceStore.publish({
      selection: { serverId: "server", workspaceId: "integration-user-choice" },
      ready: true,
    });
    act(() => {
      topRoot.render(<Upper />);
      bottomRoot.render(<ConsoleShell />);
      toggle(1, true);
    });
    act(() => {
      useApprovalTakeoverSelection.getState().recordUserNavigation();
      store.focusTab(workspaceKey, userTab);
    });
    act(() => useSessionStore.getState().setPendingPermissions("server", new Map()));
    const layout = useWorkspaceLayoutStore.getState().layoutByWorkspace[workspaceKey];
    expect(findPaneById(layout.root, layout.focusedPaneId)?.focusedTabId).toBe(userTab);
    expect(navigation.workspace).not.toHaveBeenCalled();
    act(unpublish);
  });
});
