/// <reference types="vite/client" />
/** @vitest-environment jsdom */
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => {
  Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
    configurable: true,
    value: () => null,
  });
  return { send: vi.fn(), respond: vi.fn() };
});
vi.mock("@/runtime/host-runtime", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useHostRuntimeClient: () => ({
    sendAgentMessage: request.send,
    respondToPermissionAndWait: request.respond,
    subscribeRawMessages: () => () => {},
    subscribeConnectionStatus: () => () => {},
    on: () => () => {},
  }),
  useHostRuntimeIsConnected: () => true,
}));
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);
vi.stubGlobal("CSS", { highlights: new Map() });
vi.stubGlobal(
  "MutationObserver",
  class {
    observe() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  },
);
vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
vi.mock("react-native-unistyles", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-native-unistyles")>();
  const { lightTheme } = await import("@/styles/theme");
  return {
    ...actual,
    StyleSheet: {
      ...actual.StyleSheet,
      create: (styles: Parameters<typeof actual.StyleSheet.create>[0]) =>
        actual.StyleSheet.create(
          typeof styles === "function"
            ? (theme, runtime) => styles({ ...theme, ...lightTheme }, runtime)
            : styles,
        ),
    },
  };
});
vi.mock("react-native-reanimated", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useAnimatedStyle: (factory: () => unknown) => factory(),
}));
vi.mock("lucide-react-native", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return new Proxy(
    { ...actual, LucideProvider: ({ children }: { children: React.ReactNode }) => children },
    {
      get(target, property) {
        if (property === "then") return undefined;
        return Reflect.get(target, property) ?? (() => null);
      },
      has() {
        return true;
      },
    },
  );
});
vi.mock("@gorhom/portal", () => ({
  PortalProvider: ({ children }: { children: React.ReactNode }) => children,
  PortalHost: () => null,
  Portal: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("expo/src/winter/runtime", () => ({}));
vi.mock("expo-router/react-navigation", () => ({
  useIsFocused: () => true,
  useFocusEffect: () => {},
  NavigationContext: React.createContext(null),
  NavigationRouteContext: React.createContext(null),
}));
vi.mock("expo-router", () => ({
  router: { push: () => {}, replace: () => {}, back: () => {} },
  useRouter: () => ({ push: () => {} }),
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({}),
  usePathname: () => "/",
}));
vi.mock("@floating-ui/react-native", () => ({
  flip: () => ({}),
  offset: () => ({}),
  shift: () => ({}),
  size: () => ({}),
  useFloating: () => ({
    refs: { setFloating: () => {}, setOffsetParent: () => {} },
    floatingStyles: {},
    update: () => {},
  }),
}));
vi.mock("react-native-draggable-flatlist", () => ({
  NestableScrollContainer: ({ children }: { children?: React.ReactNode }) => children,
  NestableDraggableFlatList: () => null,
  ScaleDecorator: ({ children }: { children?: React.ReactNode }) => children,
  OpacityDecorator: ({ children }: { children?: React.ReactNode }) => children,
  ShadowDecorator: ({ children }: { children?: React.ReactNode }) => children,
  useDraggableFlatListContext: () => ({ activeKey: null }),
}));
const navigation = vi.hoisted(() => ({
  agent: vi.fn(),
  workspace: vi.fn(),
  dismissAll: vi.fn(),
  mounts: 0,
  unmounts: 0,
}));
vi.mock("@gorhom/bottom-sheet", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  const openSheets = new Set<() => void>();
  const Modal = React.forwardRef(function Modal(
    props: {
      children?: React.ReactNode;
      onChange?: (index: number) => void;
      onDismiss?: () => void;
    },
    ref,
  ) {
    const [open, setOpen] = React.useState(false);
    const latest = React.useRef(props);
    latest.current = props;
    const close = React.useCallback(() => {
      setOpen(false);
      latest.current.onChange?.(-1);
      latest.current.onDismiss?.();
      openSheets.delete(close);
    }, []);
    React.useImperativeHandle(
      ref,
      () => ({
        present: () => {
          openSheets.add(close);
          setOpen(true);
          latest.current.onChange?.(0);
        },
        dismiss: close,
        close,
        snapToIndex: () => {},
      }),
      [close],
    );
    React.useEffect(
      () => () => {
        openSheets.delete(close);
      },
      [close],
    );
    return open ? <div data-testid="native-sheet">{props.children}</div> : null;
  });
  return {
    ...actual,
    BottomSheetModal: Modal,
    useBottomSheetModal: () => ({
      dismissAll: () => {
        navigation.dismissAll();
        for (const close of openSheets) close();
      },
    }),
  };
});
vi.mock("../console/approval/approval-takeover-host", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../console/approval/approval-takeover-host")>();
  return {
    ApprovalTakeoverHost: (props: { active: boolean }) => {
      React.useEffect(() => {
        navigation.mounts++;
        return () => {
          navigation.unmounts++;
        };
      }, []);
      return <actual.ApprovalTakeoverHost {...props} />;
    },
  };
});
// The unit runner cannot execute Metro's conditional require with the build flag on.
// Retain the production helper's enabled branch while testing the real track callbacks.
vi.mock("@/dual-overlays", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/dual-overlays")>();
  const { useApprovalTakeoverSelection } =
    await import("@/agent-stream/approval-takeover-selection");
  return {
    ...actual,
    recordBottomUserNavigation: () =>
      useApprovalTakeoverSelection.getState().recordUserNavigation(),
  };
});
vi.mock("@/utils/navigate-to-agent", () => ({ navigateToAgent: navigation.agent }));
vi.mock("@/stores/navigation-active-workspace-store", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  navigateToWorkspace: navigation.workspace,
}));
import { BottomComposerScreen } from "./bottom-composer";
import { BottomScreenProviders } from "../bottom-screen-providers";
import { useDualScreenStore } from "../dual-screen-store";
import { visibleWorkspaceStore } from "../shared/visible-workspace";
import { useWorkspaceLayoutStore, findPaneById } from "@/stores/workspace-layout-store";
import { useSessionStore, type Agent, type SessionState } from "@/stores/session-store";
import type { PendingPermission } from "@/types/shared";
import { useApprovalTakeoverSelection } from "@/agent-stream/approval-takeover-selection";
import { confirmBottomDialog } from "../overlays/bottom-confirm-dialog";
import { useConsoleTabStore } from "../console/console-tab-store";

const permission: PendingPermission = {
  key: "b:req",
  agentId: "b",
  request: {
    id: "req",
    provider: "claude",
    kind: "tool",
    name: "bash",
    title: "Run",
    actions: [{ id: "allow", label: "Allow", behavior: "allow" }],
  },
};
const agent = (id: string, workspaceId: string) =>
  ({
    id,
    serverId: "host",
    workspaceId,
    title: id,
    cwd: "/repo",
    status: "running",
    createdAt: new Date(),
    turn: { phase: "idle", cancellationRequestId: null },
    provider: "claude",
    pendingPermissions: [],
    updatedAt: new Date(),
    labels: {},
  }) as unknown as Agent;
const empty = () => new Map();
function setup() {
  const sessions = {
    host: {
      serverId: "host",
      client: null,
      agents: new Map([
        ["a", agent("a", "one")],
        ["b", agent("b", "two")],
      ]),
      agentDetails: empty(),
      workspaces: empty(),
      projects: empty(),
      agentTasks: empty(),
      pendingPermissions: empty(),
      queuedMessages: empty(),
      messageSubmissions: empty(),
      agentStreamTail: empty(),
      agentStreamHead: empty(),
      agentTimelineCursor: empty(),
      agentTimelineHasOlder: empty(),
      agentTimelineHasNewer: empty(),
      agentTimelineOlderFetchInFlight: empty(),
      agentHistorySyncGeneration: empty(),
      agentAuthoritativeHistoryApplied: empty(),
      initializingAgents: empty(),
      workspaceAgentActivity: empty(),
      restoringWorkspaces: empty(),
      fileExplorer: empty(),
    } as unknown as SessionState,
  };
  useSessionStore.setState({ sessions, agentLastActivity: new Map() });
  const store = useWorkspaceLayoutStore.getState();
  const a = store.openTab({
    workspaceKey: "host:one",
    target: { kind: "agent", agentId: "a" },
    intent: "reveal",
  })!;
  const b = store.openTab({
    workspaceKey: "host:two",
    target: { kind: "agent", agentId: "b" },
    intent: "reveal",
  })!;
  const release = visibleWorkspaceStore.publish({
    selection: { serverId: "host", workspaceId: "one" },
    ready: true,
  });
  useDualScreenStore.getState().applySnapshot({
    sequence: 1,
    reason: "test",
    dual: {
      surfaceMounted: true,
      surfaceVisible: true,
      displayOn: true,
      foreground: true,
      displayId: 2,
      generation: 1,
      reason: "test",
    },
    metrics: { generation: 1, widthPx: 1240, heightPx: 1800, densityDpi: 369 },
    ime: { generation: 1, bottomPx: 0, densityDpi: 369 },
  });
  const node = document.createElement("div");
  const root = createRoot(node);
  return { store, a, b, node, root, release };
}
function focused(workspace: string) {
  const layout = useWorkspaceLayoutStore.getState().layoutByWorkspace[`host:${workspace}`];
  return findPaneById(layout.root, layout.focusedPaneId)?.focusedTabId;
}
describe("approval takeover in bottom screen", () => {
  it("keeps the host and restores the original tab through a ready gap and consecutive approvals", async () => {
    const { store, a, b, node, root, release } = setup();
    useConsoleTabStore.getState().setActiveTab("usage");
    navigation.agent.mockReset();
    navigation.workspace.mockReset();
    navigation.dismissAll.mockReset();
    navigation.mounts = 0;
    navigation.unmounts = 0;
    navigation.agent.mockImplementation(() => {
      visibleWorkspaceStore.publish({
        selection: { serverId: "host", workspaceId: "two" },
        ready: false,
      });
    });
    try {
      await act(async () =>
        root.render(
          <BottomScreenProviders>
            <BottomComposerScreen />
          </BottomScreenProviders>,
        ),
      );
      await act(async () =>
        useSessionStore
          .getState()
          .setPendingPermissions("host", new Map([[permission.key, permission]])),
      );
      expect(navigation.agent).toHaveBeenCalledTimes(1);
      expect(node.querySelector('[data-testid="bottom-composer-disabled"]')).not.toBeNull();
      await act(async () => {
        visibleWorkspaceStore.publish({
          selection: { serverId: "host", workspaceId: "two" },
          ready: true,
        });
        store.focusTab("host:two", b);
      });
      const second = {
        ...permission,
        key: "b:req2",
        request: { ...permission.request, id: "req2" },
      };
      await act(async () =>
        useSessionStore.getState().setPendingPermissions(
          "host",
          new Map([
            [permission.key, permission],
            [second.key, second],
          ]),
        ),
      );
      await act(async () =>
        useSessionStore.getState().setPendingPermissions("host", new Map([[second.key, second]])),
      );
      await act(async () => useSessionStore.getState().setPendingPermissions("host", new Map()));
      expect(navigation.workspace).not.toHaveBeenCalled();
      await act(async () =>
        visibleWorkspaceStore.publish({
          selection: { serverId: "host", workspaceId: "two" },
          ready: true,
        }),
      );
      expect(navigation.workspace).toHaveBeenCalledWith({ serverId: "host", workspaceId: "one" });
      expect(focused("one")).toBe(a);
      expect(navigation.dismissAll).toHaveBeenCalledTimes(1);
      expect(navigation.mounts).toBe(1);
      expect(navigation.unmounts).toBe(0);
      expect(useConsoleTabStore.getState().activeTab).toBe("usage");
    } finally {
      await act(async () => root.unmount());
      release();
      useDualScreenStore.getState().reset();
      useSessionStore.setState({ sessions: {} });
    }
  }, 30000);
  it("mounts the question card in the real bottom composer assembly", async () => {
    const { store, b, node, root, release } = setup();
    const question: PendingPermission = {
      key: "b:question",
      agentId: "b",
      request: {
        id: "question",
        provider: "pi",
        kind: "question",
        name: "Pi ask_user_question",
        title: "Which path should I take?",
        input: {
          questions: [
            {
              question: "Which path should I take?",
              header: "Path",
              options: [{ label: "Fast" }, { label: "Careful" }],
              multiSelect: false,
              allowOther: true,
            },
          ],
        },
      },
    };
    try {
      await act(async () =>
        root.render(
          <BottomScreenProviders>
            <BottomComposerScreen />
          </BottomScreenProviders>,
        ),
      );
      await act(async () =>
        useSessionStore
          .getState()
          .setPendingPermissions("host", new Map([[question.key, question]])),
      );

      expect(node.querySelector('[data-testid="approval-takeover"]')).not.toBeNull();
      await act(async () => {
        visibleWorkspaceStore.publish({
          selection: { serverId: "host", workspaceId: "two" },
          ready: true,
        });
        store.focusTab("host:two", b);
      });
      expect(node.querySelector('[data-testid="approval-takeover"]')).not.toBeNull();
      expect(node.querySelector('[data-testid="question-form-card"]')).not.toBeNull();
      const fast = node.querySelector('[aria-label="Fast"]') as HTMLElement;
      expect(fast).not.toBeNull();
      act(() => fast.click());
      expect(fast.getAttribute("aria-checked")).toBe("true");
      expect(node.querySelector('[data-testid="question-form-primary-action"]')).not.toBeNull();
    } finally {
      await act(async () => root.unmount());
      release();
      useDualScreenStore.getState().reset();
      useSessionStore.setState({ sessions: {} });
    }
  }, 30000);
  it("restores the original tab after same-workspace navigation and cancels all confirmations", async () => {
    const { store, a, node, root, release } = setup();
    const session = useSessionStore.getState().sessions.host;
    useSessionStore.setState({
      sessions: {
        host: {
          ...session,
          agents: new Map([
            ["a", agent("a", "one")],
            ["b", agent("b", "one")],
          ]),
        },
      },
    });
    const b = store.openTab({
      workspaceKey: "host:one",
      target: { kind: "agent", agentId: "b" },
      intent: "reveal",
    })!;
    store.focusTab("host:one", a);
    navigation.agent.mockReset();
    navigation.workspace.mockReset();
    navigation.dismissAll.mockReset();
    navigation.mounts = 0;
    navigation.unmounts = 0;
    navigation.agent.mockImplementation(() => store.focusTab("host:one", b));
    const action = vi.fn();
    try {
      await act(async () =>
        root.render(
          <BottomScreenProviders>
            <BottomComposerScreen />
          </BottomScreenProviders>,
        ),
      );
      let first!: Promise<boolean>;
      let second!: Promise<boolean>;
      await act(async () => {
        first = confirmBottomDialog({ title: "Archive?", message: "Confirm" });
        second = confirmBottomDialog({ title: "Detach?", message: "Confirm" });
      });
      expect(node.querySelector('[data-testid="bottom-confirm-dialog"]')).not.toBeNull();
      await act(async () =>
        useSessionStore
          .getState()
          .setPendingPermissions("host", new Map([[permission.key, permission]])),
      );
      await act(async () => {
        if (await first) action();
        expect(await second).toBe(false);
      });
      expect(action).not.toHaveBeenCalled();
      expect(node.querySelector('[data-testid="bottom-confirm-dialog"]')).toBeNull();
      expect(focused("one")).toBe(b);
      await act(async () => useSessionStore.getState().setPendingPermissions("host", new Map()));
      expect(focused("one")).toBe(a);
      expect(navigation.mounts).toBe(1);
      expect(navigation.unmounts).toBe(0);
      expect(navigation.dismissAll).toHaveBeenCalledTimes(1);
      expect(node.querySelector('[data-testid="approval-takeover"]')).toBeNull();
    } finally {
      await act(async () => root.unmount());
      release();
      useDualScreenStore.getState().reset();
      useSessionStore.setState({ sessions: {} });
    }
  }, 30000);
  it.each(["two", "three"])(
    "respects a track choice in workspace %s",
    async (childWorkspace) => {
      const { store, b, node, root, release } = setup();
      const session = useSessionStore.getState().sessions.host;
      const child = { ...agent("child", childWorkspace), labels: { "paseo.parent-agent-id": "b" } };
      useSessionStore.setState({
        sessions: { host: { ...session, agents: new Map([...session.agents, ["child", child]]) } },
      });
      navigation.agent.mockReset();
      navigation.workspace.mockReset();
      navigation.agent.mockImplementation(({ agentId }: { agentId: string }) => {
        if (agentId === "b") {
          visibleWorkspaceStore.publish({
            selection: { serverId: "host", workspaceId: "two" },
            ready: true,
          });
          store.focusTab("host:two", b);
        } else
          visibleWorkspaceStore.publish({
            selection: { serverId: "host", workspaceId: childWorkspace },
            ready: true,
          });
      });
      try {
        await act(async () =>
          root.render(
            <BottomScreenProviders>
              <BottomComposerScreen />
            </BottomScreenProviders>,
          ),
        );
        await act(async () =>
          useSessionStore
            .getState()
            .setPendingPermissions("host", new Map([[permission.key, permission]])),
        );
        const header = node.querySelector<HTMLElement>('[data-testid="subagents-track-header"]');
        expect(header).not.toBeNull();
        await act(async () => header!.click());
        const row = node.querySelector<HTMLElement>('[data-testid="subagents-track-row-child"]');
        expect(row).not.toBeNull();
        const revision = useApprovalTakeoverSelection.getState().userNavigationRevision;
        await act(async () => row!.click());
        expect(useApprovalTakeoverSelection.getState().userNavigationRevision).toBe(revision + 1);
        await act(async () => useSessionStore.getState().setPendingPermissions("host", new Map()));
        expect(navigation.workspace).not.toHaveBeenCalled();
      } finally {
        await act(async () => root.unmount());
        release();
        useDualScreenStore.getState().reset();
        useSessionStore.setState({ sessions: {} });
      }
    },
    30000,
  );
  it("dismisses an open model sheet when approval starts", async () => {
    const { node, root, release } = setup();
    const session = useSessionStore.getState().sessions.host;
    useSessionStore.setState({
      sessions: { host: { ...session, client: {} as SessionState["client"] } },
    });
    navigation.agent.mockReset();
    navigation.workspace.mockReset();
    navigation.dismissAll.mockReset();
    try {
      await act(async () =>
        root.render(
          <BottomScreenProviders>
            <BottomComposerScreen />
          </BottomScreenProviders>,
        ),
      );
      await act(async () =>
        node.querySelector<HTMLElement>('[data-testid="combined-model-selector"]')!.click(),
      );
      expect(node.querySelector('[data-testid="agent-controls-model-sheet"]')).not.toBeNull();
      await act(async () =>
        useSessionStore
          .getState()
          .setPendingPermissions("host", new Map([[permission.key, permission]])),
      );
      expect(navigation.dismissAll).toHaveBeenCalledTimes(1);
      expect(node.querySelector('[data-testid="agent-controls-model-sheet"]')).toBeNull();
      await act(async () => useSessionStore.getState().setPendingPermissions("host", new Map()));
      expect(node.querySelector('[data-testid="agent-controls-model-sheet"]')).toBeNull();
    } finally {
      await act(async () => root.unmount());
      release();
      useDualScreenStore.getState().reset();
      useSessionStore.setState({ sessions: {} });
    }
  }, 30000);
  it.each(["new", "close"])(
    "does not restore after a user %s changes the focused tab",
    async (action) => {
      const { store, b, root, release } = setup();
      navigation.agent.mockReset();
      navigation.workspace.mockReset();
      navigation.agent.mockImplementation(() => {
        visibleWorkspaceStore.publish({
          selection: { serverId: "host", workspaceId: "two" },
          ready: true,
        });
        store.focusTab("host:two", b);
      });
      try {
        await act(async () =>
          root.render(
            <BottomScreenProviders>
              <BottomComposerScreen />
            </BottomScreenProviders>,
          ),
        );
        await act(async () =>
          useSessionStore
            .getState()
            .setPendingPermissions("host", new Map([[permission.key, permission]])),
        );
        const revision = useApprovalTakeoverSelection.getState().userNavigationRevision;
        let other: string | null = null;
        if (action === "close") {
          await act(async () => {
            other = store.openTab({
              workspaceKey: "host:two",
              target: { kind: "new_tab" },
              intent: "new",
            });
            store.focusTab("host:two", b);
          });
          await act(async () => store.closeTab("host:two", b));
        } else {
          await act(async () => {
            other = store.openTab({
              workspaceKey: "host:two",
              target: { kind: "new_tab" },
              intent: "new",
            });
          });
        }
        const chosen = focused("two");
        expect(useApprovalTakeoverSelection.getState().userNavigationRevision).toBe(revision);
        expect(chosen).not.toBe(b);
        if (action === "new") expect(chosen).toBe(other);
        await act(async () => useSessionStore.getState().setPendingPermissions("host", new Map()));
        expect(navigation.workspace).not.toHaveBeenCalled();
        expect(focused("two")).toBe(chosen);
      } finally {
        await act(async () => root.unmount());
        release();
        useDualScreenStore.getState().reset();
        useSessionStore.setState({ sessions: {} });
      }
    },
    30000,
  );
  it("abandons a pending restore when the route never becomes ready before the deadline", async () => {
    const { root, release } = setup();
    navigation.agent.mockReset();
    navigation.workspace.mockReset();
    navigation.agent.mockImplementation(() =>
      visibleWorkspaceStore.publish({
        selection: { serverId: "host", workspaceId: "two" },
        ready: false,
      }),
    );
    try {
      await act(async () =>
        root.render(
          <BottomScreenProviders>
            <BottomComposerScreen />
          </BottomScreenProviders>,
        ),
      );
      vi.useFakeTimers();
      await act(async () =>
        useSessionStore
          .getState()
          .setPendingPermissions("host", new Map([[permission.key, permission]])),
      );
      await act(async () => useSessionStore.getState().setPendingPermissions("host", new Map()));
      expect(navigation.workspace).not.toHaveBeenCalled();
      await act(async () => vi.advanceTimersByTime(10_000));
      await act(async () =>
        visibleWorkspaceStore.publish({
          selection: { serverId: "host", workspaceId: "two" },
          ready: true,
        }),
      );
      expect(navigation.workspace).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      await act(async () => root.unmount());
      release();
      useDualScreenStore.getState().reset();
      useSessionStore.setState({ sessions: {} });
    }
  }, 30000);
  it("keeps the original workspace when another approval arrives during the ready gap", async () => {
    const { store, a, root, release } = setup();
    const session = useSessionStore.getState().sessions.host;
    useSessionStore.setState({
      sessions: {
        host: { ...session, agents: new Map([...session.agents, ["c", agent("c", "three")]]) },
      },
    });
    const c = store.openTab({
      workspaceKey: "host:three",
      target: { kind: "agent", agentId: "c" },
      intent: "reveal",
    })!;
    const second: PendingPermission = {
      ...permission,
      key: "c:req",
      agentId: "c",
      request: { ...permission.request, id: "c-request" },
    };
    navigation.agent.mockReset();
    navigation.workspace.mockReset();
    navigation.dismissAll.mockReset();
    navigation.agent.mockImplementation(({ agentId }: { agentId: string }) => {
      visibleWorkspaceStore.publish({
        selection: { serverId: "host", workspaceId: agentId === "b" ? "two" : "three" },
        ready: false,
      });
    });
    try {
      await act(async () =>
        root.render(
          <BottomScreenProviders>
            <BottomComposerScreen />
          </BottomScreenProviders>,
        ),
      );
      await act(async () =>
        useSessionStore
          .getState()
          .setPendingPermissions("host", new Map([[permission.key, permission]])),
      );
      await act(async () => useSessionStore.getState().setPendingPermissions("host", new Map()));
      expect(navigation.workspace).not.toHaveBeenCalled();
      await act(async () =>
        useSessionStore.getState().setPendingPermissions("host", new Map([[second.key, second]])),
      );
      expect(navigation.agent).toHaveBeenCalledTimes(2);
      await act(async () => useSessionStore.getState().setPendingPermissions("host", new Map()));
      expect(navigation.workspace).not.toHaveBeenCalled();
      await act(async () => {
        store.focusTab("host:three", c);
        visibleWorkspaceStore.publish({
          selection: { serverId: "host", workspaceId: "three" },
          ready: true,
        });
      });
      expect(navigation.workspace).toHaveBeenCalledWith({ serverId: "host", workspaceId: "one" });
      expect(focused("one")).toBe(a);
      expect(navigation.dismissAll).toHaveBeenCalledTimes(2);
    } finally {
      await act(async () => root.unmount());
      release();
      useDualScreenStore.getState().reset();
      useSessionStore.setState({ sessions: {} });
    }
  }, 30000);
});
