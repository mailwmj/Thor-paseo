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
// The unit runner cannot execute Metro's conditional require with the build flag on.
// Retain the production helper's enabled branch while testing the real track callbacks.
vi.mock("@/dual-overlays", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/dual-overlays")>();
  const { useConsoleTabStore } = await import("../console/console-tab-store");
  return {
    ...actual,
    showBottomGitTab: () => useConsoleTabStore.getState().openMoreSubpage("git"),
  };
});
// The switch-off build resolves the dual state through a conditional `require`; in the unit
// runner that loads a second copy of the store, so the lower card would never see itself as the
// owner. Read the same store this file uses.
vi.mock("@/dual-top-clean", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/dual-top-clean")>();
  const { useDualScreenStore } = await import("../dual-screen-store");
  return {
    ...actual,
    getIsThorDualActive: () => {
      const dual = useDualScreenStore.getState().dual;
      return dual.surfaceVisible && dual.displayOn && dual.foreground;
    },
    useIsThorDualActive: () =>
      useDualScreenStore(
        (state) => state.dual.surfaceVisible && state.dual.displayOn && state.dual.foreground,
      ),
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
  // Attach to document.body so jsdom focus() moves document.activeElement; otherwise Composer's
  // focusWithRetries on model-sheet dismiss cannot observe focus and retries past unmount.
  const node = document.createElement("div");
  document.body.appendChild(node);
  const root = createRoot(node);
  return { store, a, b, node, root, release };
}
function focused(workspace: string) {
  const layout = useWorkspaceLayoutStore.getState().layoutByWorkspace[`host:${workspace}`];
  return findPaneById(layout.root, layout.focusedPaneId)?.focusedTabId;
}
function setPending(map: Map<string, PendingPermission>) {
  useSessionStore.getState().setPendingPermissions("host", map);
}

function secondRequest(): PendingPermission {
  return {
    ...permission,
    key: "c:req",
    agentId: "c",
    request: { ...permission.request, id: "c-request" },
  };
}

function withAgentC(): void {
  const session = useSessionStore.getState().sessions.host;
  useSessionStore.setState({
    sessions: {
      host: { ...session, agents: new Map([...session.agents, ["c", agent("c", "three")]]) },
    },
  });
}

function cardIn(node: HTMLElement) {
  return node.querySelector(
    '[data-testid="console-conversation"] [data-testid="approval-takeover"]',
  );
}

/**
 * Card R-01: the resting dock is one line, and focusing the editor is what expands it again. The
 * focus event itself is what the composer listens for.
 */
async function focusDockEditor(node: HTMLElement) {
  const editor = node.querySelector<HTMLElement>("textarea, input, [contenteditable='true']");
  if (!editor) throw new Error("the dock has no editor to focus");
  await act(async () => {
    editor.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
  });
}

describe("approval in the lower conversation page", () => {
  it("walks consecutive requests through their pages and returns to the tab", async () => {
    const { node, root, release } = setup();
    withAgentC();
    useConsoleTabStore.getState().setActiveTab("usage");
    const topTab = focused("one");
    request.respond.mockReset();
    request.respond.mockResolvedValue({ status: "ok" });
    navigation.dismissAll.mockReset();
    try {
      await act(async () =>
        root.render(
          <BottomScreenProviders>
            <BottomComposerScreen />
          </BottomScreenProviders>,
        ),
      );
      await act(async () => setPending(new Map([[permission.key, permission]])));

      expect(useConsoleTabStore.getState().conversation).toEqual({
        serverId: "host",
        workspaceId: "two",
        agentId: "b",
      });
      expect(cardIn(node)).not.toBeNull();
      expect(node.querySelector('[data-testid="console-conversation-title"]')?.textContent).toBe(
        "b",
      );
      expect(useConsoleTabStore.getState().activeTab).toBe("usage");
      expect(focused("one")).toBe(topTab);

      const second = secondRequest();
      await act(async () =>
        setPending(
          new Map([
            [permission.key, permission],
            [second.key, second],
          ]),
        ),
      );
      expect(node.querySelector('[data-testid="approval-takeover-queue-badge"]')?.textContent).toBe(
        "1/2",
      );

      await act(async () => {
        (
          node.querySelector('[data-testid="permission-request-action-allow"]') as HTMLElement
        ).click();
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      await act(async () => setPending(new Map([[second.key, second]])));

      expect(useConsoleTabStore.getState().conversation?.agentId).toBe("c");
      expect(node.querySelector('[data-testid="console-conversation-title"]')?.textContent).toBe(
        "c",
      );
      expect(request.respond).toHaveBeenCalledTimes(1);
      // The first arrival, the queued second one (every arrival preempts) and the switch to it.
      expect(navigation.dismissAll).toHaveBeenCalledTimes(3);

      await act(async () => {
        (
          node.querySelector('[data-testid="permission-request-action-allow"]') as HTMLElement
        ).click();
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      await act(async () => setPending(new Map()));

      expect(request.respond).toHaveBeenCalledTimes(2);
      expect(useConsoleTabStore.getState().conversation).toBeNull();
      expect(useConsoleTabStore.getState().activeTab).toBe("usage");
      expect(cardIn(node)).toBeNull();
      expect(focused("one")).toBe(topTab);
    } finally {
      await act(async () => root.unmount());
      node.remove();
      release();
      useDualScreenStore.getState().reset();
      useConsoleTabStore.getState().reset();
      useSessionStore.setState({ sessions: {} });
    }
  }, 30000);

  it("mounts the question card inside the request's conversation page", async () => {
    const { node, root, release } = setup();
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
      await act(async () => setPending(new Map([[question.key, question]])));

      expect(useConsoleTabStore.getState().conversation?.agentId).toBe("b");
      expect(cardIn(node)).not.toBeNull();
      expect(node.querySelector('[data-testid="question-form-card"]')).not.toBeNull();
      const fast = node.querySelector('[aria-label="Fast"]') as HTMLElement;
      expect(fast).not.toBeNull();
      act(() => fast.click());
      expect(fast.getAttribute("aria-checked")).toBe("true");
      expect(node.querySelector('[data-testid="question-form-primary-action"]')).not.toBeNull();
    } finally {
      await act(async () => root.unmount());
      node.remove();
      release();
      useDualScreenStore.getState().reset();
      useConsoleTabStore.getState().reset();
      useSessionStore.setState({ sessions: {} });
    }
  }, 30000);

  it("cancels the lower confirmations before the request's page opens", async () => {
    const { node, root, release } = setup();
    const action = vi.fn();
    navigation.dismissAll.mockReset();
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
      await act(async () => setPending(new Map([[permission.key, permission]])));
      await act(async () => {
        if (await first) action();
        expect(await second).toBe(false);
      });

      expect(action).not.toHaveBeenCalled();
      expect(node.querySelector('[data-testid="bottom-confirm-dialog"]')).toBeNull();
      expect(useConsoleTabStore.getState().conversation?.agentId).toBe("b");
      expect(cardIn(node)).not.toBeNull();
      expect(navigation.dismissAll).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => root.unmount());
      node.remove();
      release();
      useDualScreenStore.getState().reset();
      useConsoleTabStore.getState().reset();
      useSessionStore.setState({ sessions: {} });
    }
  }, 30000);

  it("dismisses an open model sheet when the request arrives", async () => {
    const { node, root, release } = setup();
    const session = useSessionStore.getState().sessions.host;
    useSessionStore.setState({
      sessions: { host: { ...session, client: {} as SessionState["client"] } },
    });
    navigation.dismissAll.mockReset();
    try {
      await act(async () =>
        root.render(
          <BottomScreenProviders>
            <BottomComposerScreen />
          </BottomScreenProviders>,
        ),
      );
      // Card R-01: the resting dock is one line, so the model chip is the focused dock's.
      await focusDockEditor(node);
      await act(async () =>
        node.querySelector<HTMLElement>('[data-testid="combined-model-selector"]')!.click(),
      );
      expect(node.querySelector('[data-testid="agent-controls-model-sheet"]')).not.toBeNull();
      await act(async () => setPending(new Map([[permission.key, permission]])));

      expect(navigation.dismissAll).toHaveBeenCalledTimes(1);
      expect(node.querySelector('[data-testid="agent-controls-model-sheet"]')).toBeNull();
      expect(useConsoleTabStore.getState().conversation?.agentId).toBe("b");
      expect(cardIn(node)).not.toBeNull();
      await act(async () => setPending(new Map()));
      expect(node.querySelector('[data-testid="agent-controls-model-sheet"]')).toBeNull();
    } finally {
      await act(async () => root.unmount());
      node.remove();
      release();
      useDualScreenStore.getState().reset();
      useConsoleTabStore.getState().reset();
      useSessionStore.setState({ sessions: {} });
    }
  }, 30000);
});
