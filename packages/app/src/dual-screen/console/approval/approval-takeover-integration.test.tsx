/** @vitest-environment jsdom */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DaemonClient } from "@getpaseo/client/internal/daemon-client";
import type { PendingPermission } from "@/types/shared";
import { useSessionStore } from "@/stores/session-store";
import { useWorkspaceLayoutStore, findPaneById } from "@/stores/workspace-layout-store";
import { useDualScreenStore } from "@/dual-screen/dual-screen-store";
import { __setThorDualActiveForTest } from "@/dual-top-clean";
import { PendingPermissionCards } from "@/agent-stream/pending-permission-cards";
import { ConsoleShell } from "../console-shell";
import { useConsoleTabStore } from "../console-tab-store";
import { thorFocus } from "../../focus/focus-store";
import { visibleWorkspaceStore } from "../../shared/visible-workspace";
import {
  createAgentFixture,
  createSessionFixture,
} from "../conversation/conversation-test-fixtures";

vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
// The Git tab behind the shell has its own suite; the real Changes surface needs a full theme.
vi.mock("@/git/diff-pane", () => ({ ControlledChangesSurface: () => null }));

vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: () => ({
    t: (key: string, options?: Record<string, string>) =>
      ({
        "console.conversation.openOnTop": "Open on top",
        "common.actions.back": "Back",
        "agentList.fallbackTitle": "New session",
      })[key] ??
      options?.agent ??
      key,
  }),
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
// Each tab content has its own suite; only the shell and its approval state matter here.
vi.mock("@/dual-screen/console/tabs/status-tab", () => ({ ConsoleStatusTab: () => null }));
vi.mock("@/dual-screen/console/tabs/usage-tab", () => ({ ConsoleUsageTab: () => null }));
vi.mock("@/dual-screen/console/tabs/more-tab", () => ({ ConsoleMoreTab: () => null }));
vi.mock("@/dual-screen/console/console-workspaces-tab", () => ({
  ConsoleWorkspacesTab: () => null,
}));
// The upstream timeline is its own suite's subject; this one is about which page the card is on.
vi.mock("@/agent-stream/view", async () => {
  const { forwardRef, useImperativeHandle } = await import("react");
  return {
    AgentStreamView: forwardRef(function StreamViewMock(
      props: Record<string, unknown>,
      ref: React.Ref<unknown>,
    ) {
      useImperativeHandle(ref, () => ({
        scrollToBottom: () => {},
        prepareForViewportChange: () => {},
      }));
      return <div data-testid="stream-view" data-agent={String(props.agentId)} />;
    }),
  };
});
vi.mock("@/dual-screen/console/conversation/use-viewed-conversation", () => ({
  useViewedConversationAgent: () => {},
}));
vi.mock("@/runtime/host-runtime", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/runtime/host-runtime")>()),
  useHostRuntimeClient: (serverId: string) =>
    useSessionStore((state) => state.sessions[serverId]?.client ?? null),
}));
vi.mock("@/components/markdown/renderer", () => ({
  MarkdownRenderer: ({ text }: { text: string }) => <span>{text}</span>,
}));

const allowAction = { id: "allow", label: "Allow", behavior: "allow" as const };

// THOR(approval-takeover): the preemption callback closes the lower screen's overlays; the host
// must ask for it on every arrival, so this suite watches the calls instead of a real sheet.
const preempted = vi.hoisted(() => ({ calls: 0 }));
vi.mock("@/dual-screen/overlays/approval-preemption", () => ({
  useApprovalPreemption: () => () => {
    preempted.calls += 1;
  },
}));

function createPermission(key: string, agentId: string): PendingPermission {
  return {
    key,
    agentId,
    request: {
      id: key,
      provider: "claude",
      kind: "tool",
      name: "bash",
      title: "Run command",
      actions: [allowAction],
    },
  };
}

const PERMISSION_A = createPermission("agent-a:request", "agent-a");
const PERMISSION_B = createPermission("agent-b:request", "agent-b");

function installSession(
  client: DaemonClient,
  permissions: PendingPermission[],
  background = false,
): void {
  const session = createSessionFixture({
    agents: [
      createAgentFixture({
        id: "agent-a",
        serverId: "server",
        workspaceId: "ws-a",
        title: "Agent A",
        background,
      }),
      createAgentFixture({
        id: "agent-b",
        serverId: "server",
        workspaceId: "ws-b",
        title: "Agent B",
      }),
    ],
  });
  useSessionStore.setState({
    sessions: {
      server: {
        ...session,
        serverId: "server",
        client,
        pendingPermissions: new Map(permissions.map((permission) => [permission.key, permission])),
        workspaces: new Map(),
      },
    },
  });
}

function Upper() {
  const session = useSessionStore((state) => state.sessions.server);
  const permissions = session ? [...session.pendingPermissions.values()] : [];
  return (
    <PendingPermissionCards
      permissions={permissions}
      client={session?.client ?? null}
      serverId="server"
    />
  );
}

function arrive(...permissions: PendingPermission[]) {
  act(() =>
    useSessionStore
      .getState()
      .setPendingPermissions("server", new Map(permissions.map((item) => [item.key, item]))),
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

function allowIn(container: HTMLElement) {
  return container.querySelector('[data-testid="permission-request-action-allow"]') as HTMLElement;
}

describe("approval in the lower conversation page", () => {
  let top: HTMLDivElement;
  let bottom: HTMLDivElement;
  let topRoot: Root;
  let bottomRoot: Root;
  let unpublish: () => void;

  beforeEach(() => {
    top = document.createElement("div");
    bottom = document.createElement("div");
    document.body.append(top, bottom);
    topRoot = createRoot(top);
    bottomRoot = createRoot(bottom);
    useDualScreenStore.getState().reset();
    useConsoleTabStore.getState().reset();
    thorFocus.reset();
    useWorkspaceLayoutStore.setState({ layoutByWorkspace: {} });
    // The upper screen: one workspace with one tab, nothing to do with the requests.
    const store = useWorkspaceLayoutStore.getState();
    const tabId = store.openTab({
      workspaceKey: "server:ws-top",
      target: { kind: "agent", agentId: "agent-top" },
      intent: "reveal",
    });
    if (tabId) store.focusTab("server:ws-top", tabId);
    unpublish = visibleWorkspaceStore.publish({
      selection: { serverId: "server", workspaceId: "ws-top" },
      ready: true,
    });
    useConsoleTabStore.getState().setActiveTab("status");
  });

  afterEach(() => {
    act(() => {
      topRoot.unmount();
      bottomRoot.unmount();
      useSessionStore.setState({ sessions: {} });
      useDualScreenStore.getState().reset();
      thorFocus.reset();
    });
    unpublish();
    top.remove();
    bottom.remove();
  });

  function mount(client: DaemonClient, permissions: PendingPermission[] = []) {
    installSession(client, permissions);
    act(() => {
      topRoot.render(<Upper />);
      bottomRoot.render(<ConsoleShell />);
      toggle(1, true);
    });
  }

  function topFocusedTab() {
    const layout = useWorkspaceLayoutStore.getState().layoutByWorkspace["server:ws-top"];
    return findPaneById(layout.root, layout.focusedPaneId)?.focusedTabId;
  }

  it("opens the requesting agent's conversation with the card inside and leaves the upper screen alone", () => {
    mount({} as DaemonClient);
    const topTabBefore = topFocusedTab();

    arrive(PERMISSION_A);

    expect(visibleWorkspaceStore.getSnapshot().selection).toEqual({
      serverId: "server",
      workspaceId: "ws-top",
    });
    expect(topFocusedTab()).toBe(topTabBefore);
    expect(useConsoleTabStore.getState().activeTab).toBe("status");
    expect(useConsoleTabStore.getState().conversation).toEqual({
      serverId: "server",
      workspaceId: "ws-a",
      agentId: "agent-a",
    });
    const page = bottom.querySelector('[data-testid="console-conversation"]');
    expect(page?.querySelector('[data-testid="approval-takeover"]')).not.toBeNull();
    expect(bottom.querySelector('[data-testid="console-conversation-title"]')?.textContent).toBe(
      "Agent A",
    );
  });

  it("shows the queue position and walks the requests, then returns to the tab", async () => {
    const client = {
      respondToPermissionAndWait: vi.fn(async () => ({
        status: "ok",
      })),
    } as unknown as DaemonClient;
    mount(client);
    arrive(PERMISSION_A);
    arrive(PERMISSION_A, PERMISSION_B);

    expect(bottom.querySelector('[data-testid="approval-takeover-queue-badge"]')?.textContent).toBe(
      "1/2",
    );
    expect(useConsoleTabStore.getState().conversation?.agentId).toBe("agent-a");

    await act(async () => {
      allowIn(bottom).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    act(() =>
      useSessionStore
        .getState()
        .setPendingPermissions("server", new Map([[PERMISSION_B.key, PERMISSION_B]])),
    );
    expect(useConsoleTabStore.getState().conversation?.agentId).toBe("agent-b");
    expect(bottom.querySelector('[data-testid="console-conversation-title"]')?.textContent).toBe(
      "Agent B",
    );

    await act(async () => {
      allowIn(bottom).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    act(() => useSessionStore.getState().setPendingPermissions("server", new Map()));

    expect(useConsoleTabStore.getState().conversation).toBeNull();
    expect(useConsoleTabStore.getState().activeTab).toBe("status");
    expect(bottom.querySelector('[data-testid="approval-takeover"]')).toBeNull();
    expect(client.respondToPermissionAndWait).toHaveBeenCalledTimes(2);
  });

  it("returns to the conversation page that was open before the request arrived", async () => {
    const client = { respondToPermissionAndWait: vi.fn() } as unknown as DaemonClient;
    const before = { serverId: "server", workspaceId: "ws-b", agentId: "agent-b" };
    mount(client);
    act(() => useConsoleTabStore.getState().openConversation(before));

    arrive(PERMISSION_A);
    expect(useConsoleTabStore.getState().conversation?.agentId).toBe("agent-a");

    act(() => useSessionStore.getState().setPendingPermissions("server", new Map()));
    expect(useConsoleTabStore.getState().conversation).toEqual(before);
    expect(useConsoleTabStore.getState().activeTab).toBe("status");
  });

  it("keeps the upper card read-only while the lower card is the one that submits", async () => {
    const client = { respondToPermissionAndWait: vi.fn() } as unknown as DaemonClient;
    mount(client);
    arrive(PERMISSION_A);

    // The same request is on both screens; only the lower page offers its actions.
    expect(allowIn(top)).toBeNull();
    expect(allowIn(bottom)).not.toBeNull();
    await act(async () => {
      allowIn(bottom).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(client.respondToPermissionAndWait).toHaveBeenCalledTimes(1);
    expect(client.respondToPermissionAndWait).toHaveBeenCalledWith(
      "agent-a",
      "agent-a:request",
      { behavior: "allow", selectedActionId: "allow" },
      15000,
    );
  });

  it("leaves a background agent's request answerable on the upper screen only", () => {
    installSession({} as DaemonClient, [PERMISSION_A], true);
    act(() => {
      topRoot.render(<Upper />);
      bottomRoot.render(<ConsoleShell />);
      toggle(1, true);
    });
    arrive(PERMISSION_A);

    expect(top.querySelectorAll('[data-testid="permission-request-action-allow"]')).toHaveLength(1);
    expect(useConsoleTabStore.getState().conversation).toBeNull();
    expect(bottom.querySelector('[data-testid="approval-takeover"]')).toBeNull();
  });

  it("gives the card the page's whole body and hands the transcript back afterwards", () => {
    const client = { respondToPermissionAndWait: vi.fn() } as unknown as DaemonClient;
    const before = { serverId: "server", workspaceId: "ws-b", agentId: "agent-b" };
    mount(client);
    act(() => useConsoleTabStore.getState().openConversation(before));
    expect(bottom.querySelector('[data-testid="stream-view"]')).not.toBeNull();

    arrive(PERMISSION_A);

    // F-02: the card is the page below its header, so the message list steps aside entirely.
    const card = bottom.querySelector('[data-testid="approval-takeover"]') as HTMLElement;
    expect(card).not.toBeNull();
    expect(card.style.flexGrow).toBe("1");
    expect(bottom.querySelector('[data-testid="stream-view"]')).toBeNull();

    act(() => useSessionStore.getState().setPendingPermissions("server", new Map()));

    // Answered: the page that was open before comes back, transcript and all.
    expect(useConsoleTabStore.getState().conversation).toEqual(before);
    expect(bottom.querySelector('[data-testid="approval-takeover"]')).toBeNull();
    expect(bottom.querySelector('[data-testid="stream-view"]')).not.toBeNull();
  });

  it("closes what the lower screen has open for every arrival, not only the first", () => {
    mount({} as DaemonClient);
    preempted.calls = 0;

    arrive(PERMISSION_A);
    expect(preempted.calls).toBe(1);

    // A second request queues behind the one the user is answering: the card stays, but the
    // sheet the user opened in the meantime must close.
    arrive(PERMISSION_A, PERMISSION_B);
    expect(preempted.calls).toBe(2);
    expect(useConsoleTabStore.getState().conversation?.agentId).toBe("agent-a");
  });

  it("gives the card the cross, and A is the card's own action (card R1-02: 26b)", async () => {
    const client = {
      respondToPermissionAndWait: vi.fn(async () => ({ status: "ok" })),
    } as unknown as DaemonClient;
    mount(client);
    arrive(PERMISSION_A);

    expect(thorFocus.hasTrap()).toBe(true);
    act(() => thorFocus.move("down"));
    // jsdom never reports a layout, so the ring itself cannot be asserted here; the stop the
    // cursor lands on is what the card owns, and the screenshot 26b is what shows the ring.
    expect(thorFocus.getSnapshot().focusedId).toMatch(/^permission-action-focus-/);
    await act(async () => {
      thorFocus.activate();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(client.respondToPermissionAndWait).toHaveBeenCalledTimes(1);
  });

  it("keeps upstream behaviour when dual mode is off", () => {
    __setThorDualActiveForTest(false);
    try {
      installSession({} as DaemonClient, []);
      act(() => {
        topRoot.render(<Upper />);
        bottomRoot.render(<ConsoleShell />);
        toggle(1, false);
      });
      arrive(PERMISSION_A);

      expect(top.querySelectorAll('[data-testid="permission-request-action-allow"]')).toHaveLength(
        1,
      );
      expect(useConsoleTabStore.getState().conversation).toBeNull();
    } finally {
      __setThorDualActiveForTest(null);
    }
  });
});
