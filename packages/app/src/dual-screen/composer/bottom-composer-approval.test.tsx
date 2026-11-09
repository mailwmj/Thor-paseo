/**
 * @vitest-environment jsdom
 *
 * The lower surface's approval takeover, assembled for real: the actual `BottomComposerScreen`
 * inside the actual `BottomScreenProviders`, the real layout store, the real console shell and the
 * real takeover host. Only native boundaries are stood in for (the sheet presenter, the track pill's
 * panel, the markdown renderer, the router).
 *
 * The regression these tests exist for: the dock used to be keyed by the upper screen's focused
 * target, so navigating to the requesting agent unmounted `ConsoleShell` and with it the takeover
 * host. The host rebuilt its baseline at the agent it had just navigated to, and a finished
 * takeover never restored the tab the user left. Each scenario below therefore asserts the tab the
 * upper screen ends on, and `consoleShell.mounts` stays 1 throughout.
 */
import React, { act, useEffect } from "react";
import { Keyboard } from "react-native";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Agent, SessionState, WorkspaceDescriptor } from "@/stores/session-store";
import type { DaemonClient } from "@getpaseo/client/internal/daemon-client";
import type { PendingPermission } from "@/types/shared";

// The shell is mounted exactly once for the life of the surface; counting it counts the takeover
// host inside it, which is what makes "one host, one baseline" observable.
const consoleShell = vi.hoisted(() => ({ mounts: 0, unmounts: 0 }));
const navigation = vi.hoisted(() => ({
  agent: vi.fn(),
  workspace: vi.fn(),
}));

vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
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

// The status ring animates through the Web Animations API; jsdom has none.
Element.prototype.animate ??= function animate() {
  return {
    startTime: 0,
    cancel() {},
    finish() {},
    play() {},
    pause() {},
  } as unknown as Animation;
};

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
  router: { push: () => {}, replace: () => {}, back: () => {}, navigate: () => {} },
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
vi.mock("@/components/markdown/renderer", () => ({
  MarkdownRenderer: ({ text }: { text: string }) => <span>{text}</span>,
}));
vi.mock("@/components/ui/combobox", () => ({
  Combobox: () => null,
  SearchInput: () => null,
  ComboboxItem: () => null,
  ComboboxEmpty: () => null,
}));
vi.mock("@/runtime/host-runtime", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useHostRuntimeClient: (serverId: string) =>
    useSessionStore((state) => state.sessions[serverId]?.client ?? null),
}));
vi.mock("@/utils/navigate-to-agent", () => ({ navigateToAgent: navigation.agent }));
vi.mock("@/stores/navigation-active-workspace-store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/stores/navigation-active-workspace-store")>()),
  navigateToWorkspace: navigation.workspace,
}));
// The shell reads this for its dual-mode chrome; the store-based answer is what the device has.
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
// The real shell, with a mount counter around it: one mount means one takeover host and one
// baseline for the whole scenario.
vi.mock("@/dual-screen/console", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/dual-screen/console")>();
  function CountedConsoleShell(props: { showReservedInputArea?: boolean }) {
    useEffect(() => {
      consoleShell.mounts += 1;
      return () => {
        consoleShell.unmounts += 1;
      };
    }, []);
    return <actual.ConsoleShell {...props} />;
  }
  return { ...actual, ConsoleShell: CountedConsoleShell };
});
// A sheet keeps its state to itself, so this stands in for the presenter while the visibility
// tracker underneath (the path every real sheet takes) stays real.
vi.mock("@/components/adaptive-modal-sheet", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/adaptive-modal-sheet")>();
  const { useIsolatedBottomSheetVisibility } =
    await import("@/components/ui/isolated-bottom-sheet-modal");
  function FakeSheet(props: {
    visible: boolean;
    onClose: () => void;
    onDismiss?: () => void;
    children?: React.ReactNode;
    testID?: string;
  }) {
    const { handleSheetChange } = useIsolatedBottomSheetVisibility({
      visible: props.visible,
      onClose: props.onClose,
    });
    useEffect(() => {
      if (props.visible) handleSheetChange(0);
    }, [props.visible, handleSheetChange]);
    if (!props.visible) return null;
    return <div data-testid={props.testID}>{props.children}</div>;
  }
  return { ...actual, AdaptiveModalSheet: FakeSheet };
});
// The pill's panel is a sheet in this window; the rows and their handlers stay real, so choosing a
// subagent goes through the real track, its real navigation and its real user-navigation record.
vi.mock("@/composer/tracks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/composer/tracks")>();
  const { MenuRoot } = await import("@/components/ui/menu");
  function InlineTrackPill({ children }: { children?: React.ReactNode }) {
    return (
      <MenuRoot compactMode="popover">
        <div>{children}</div>
      </MenuRoot>
    );
  }
  return { ...actual, ComposerTrackPill: InlineTrackPill };
});

import { BottomScreenProviders } from "@/dual-screen/bottom-screen-providers";
import { BottomComposerScreen } from "./bottom-composer";
import { useDualScreenStore } from "@/dual-screen/dual-screen-store";
import { visibleWorkspaceStore } from "@/dual-screen/shared/visible-workspace";
import { useSessionStore } from "@/stores/session-store";
import { findPaneById, useWorkspaceLayoutStore } from "@/stores/workspace-layout-store";
import { useConsoleTabStore } from "@/dual-screen/console/console-tab-store";
import { useApprovalTakeoverSelection } from "@/agent-stream/approval-takeover-selection";
import { confirmBottomDialog } from "@/dual-screen/overlays/bottom-confirm-dialog";
import { MenuRoot, MenuTrigger } from "@/components/ui/menu";

const serverId = "server";
let workspaceOne = "workspace-one";
let workspaceTwo = "workspace-two";

function workspaceDescriptor(id: string, name: string): WorkspaceDescriptor {
  return {
    id,
    projectId: "project",
    projectDisplayName: `Project ${name}`,
    projectRootPath: "/repo",
    workspaceDirectory: "/repo",
    projectKind: "git",
    workspaceKind: "local_checkout",
    name,
    status: "done",
    createdAt: null,
    lastUserMessageAt: null,
    statusEnteredAt: null,
    archivingAt: null,
    diffStat: null,
    scripts: [],
  } as unknown as WorkspaceDescriptor;
}

interface TestAgentOptions {
  workspaceId?: string;
  title?: string;
  parentAgentId?: string;
}

function testAgent(id: string, options: TestAgentOptions = {}): Agent {
  return {
    id,
    serverId,
    title: options.title ?? id,
    cwd: "/repo",
    status: "running",
    provider: "codex",
    workspaceId: options.workspaceId ?? workspaceOne,
    labels: options.parentAgentId
      ? { "paseo.parent-agent-id": options.parentAgentId, "paseo.parent-server-id": serverId }
      : {},
    parentAgentId: options.parentAgentId ?? null,
    createdAt: new Date(2026, 0, 1),
    updatedAt: new Date(2026, 0, 1),
    lastActivityAt: null,
    lastUserMessageAt: null,
    pendingPermissions: [],
    attentionReason: null,
    requiresAttention: false,
    background: false,
    turn: { phase: "idle", cancellationRequestId: null },
    capabilities: {},
    currentModeId: null,
    availableModes: [],
    persistence: null,
    model: null,
  } as unknown as Agent;
}

function permission(key: string, agentId: string): PendingPermission {
  return {
    key,
    agentId,
    request: {
      id: key,
      provider: "codex",
      kind: "tool",
      name: "bash",
      title: `Run ${key}`,
      actions: [{ id: "allow", label: "Allow", behavior: "allow" }],
    },
  } as unknown as PendingPermission;
}

function installSession(agents: Agent[], client: DaemonClient) {
  const session = {
    serverId,
    client,
    agents: new Map(agents.map((agent) => [agent.id, agent])),
    agentDetails: new Map(),
    workspaces: new Map([
      [workspaceOne, workspaceDescriptor(workspaceOne, "one")],
      [workspaceTwo, workspaceDescriptor(workspaceTwo, "two")],
    ]),
    pendingPermissions: new Map<string, PendingPermission>(),
    agentTasks: new Map(),
    queuedMessages: new Map(),
    messageSubmissions: new Map(),
    agentStreamTail: new Map(),
    agentStreamHead: new Map(),
    agentTimelineCursor: new Map(),
    agentTimelineHasOlder: new Map(),
    agentTimelineHasNewer: new Map(),
    agentTimelineOlderFetchInFlight: new Map(),
    agentHistorySyncGeneration: new Map(),
    agentAuthoritativeHistoryApplied: new Map(),
    initializingAgents: new Map(),
    workspaceAgentActivity: new Map(),
    restoringWorkspaces: new Map(),
    fileExplorer: new Map(),
  } as unknown as SessionState;
  useSessionStore.setState({ sessions: { [serverId]: session }, agentLastActivity: new Map() });
}

function setPermissions(permissions: PendingPermission[]) {
  useSessionStore
    .getState()
    .setPendingPermissions(serverId, new Map(permissions.map((entry) => [entry.key, entry])));
}

function activateDual() {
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
}

const workspaceKey = (workspaceId: string) => `${serverId}:${workspaceId}`;

function focusedTabId(workspaceId: string): string | null {
  const layout = useWorkspaceLayoutStore.getState().layoutByWorkspace[workspaceKey(workspaceId)];
  if (!layout) return null;
  return findPaneById(layout.root, layout.focusedPaneId)?.focusedTabId ?? null;
}

function openAgentTab(workspaceId: string, agentId: string): string {
  const store = useWorkspaceLayoutStore.getState();
  const tabId = store.openTab({
    workspaceKey: workspaceKey(workspaceId),
    target: { kind: "agent", agentId },
    intent: "reveal",
  })!;
  store.focusTab(workspaceKey(workspaceId), tabId);
  return tabId;
}

/** Publishing the upper route, the way the focused workspace screen does on the device. */
function publish(workspaceId: string, ready = true) {
  return visibleWorkspaceStore.publish({
    selection: { serverId, workspaceId },
    ready,
  });
}

let wsCounter = 0;

describe("bottom surface approval takeover", () => {
  let root: Root;
  let node: HTMLDivElement;
  let releaseVisible: () => void = () => {};
  /** Agents whose workspace lands with a `ready: false` publish first, like a cold route. */
  let readyGap: Set<string>;
  let client: DaemonClient;

  beforeEach(() => {
    consoleShell.mounts = 0;
    consoleShell.unmounts = 0;
    readyGap = new Set();
    navigation.agent.mockReset();
    navigation.workspace.mockReset();
    wsCounter += 1;
    workspaceOne = `workspace-one-${wsCounter}`;
    workspaceTwo = `workspace-two-${wsCounter}`;
    useConsoleTabStore.getState().reset();
    useApprovalTakeoverSelection.setState({ identity: null, userNavigationRevision: 0 });
    client = {
      respondToPermissionAndWait: vi.fn(async () => {}),
      subscribeRawMessages: () => () => {},
      subscribeConnectionStatus: () => () => {},
      on: () => () => {},
    } as unknown as DaemonClient;
    navigation.workspace.mockImplementation(
      ({ serverId: targetServer, workspaceId }: { serverId: string; workspaceId: string }) => {
        publish(workspaceId);
        return `/host/${targetServer}/${workspaceId}`;
      },
    );
    navigation.agent.mockImplementation(
      ({ serverId: targetServer, agentId }: { serverId: string; agentId: string }) => {
        // The real one reads the agent's workspace from the session store, then navigates there.
        const agent = useSessionStore.getState().sessions[targetServer]?.agents.get(agentId);
        const targetWorkspace = agent?.workspaceId ?? workspaceOne;
        publish(targetWorkspace, !readyGap.has(agentId));
        openAgentTab(targetWorkspace, agentId);
        return `/host/${targetServer}/${agentId}`;
      },
    );
    node = document.createElement("div");
    document.body.append(node);
    root = createRoot(node);
  });

  afterEach(() => {
    act(() => root.unmount());
    node.remove();
    releaseVisible();
    releaseVisible = () => {};
    useSessionStore.setState({ sessions: {} });
    useDualScreenStore.getState().reset();
    useConsoleTabStore.getState().reset();
    useApprovalTakeoverSelection.setState({ identity: null, userNavigationRevision: 0 });
  });

  async function renderSurface(extra?: React.ReactNode) {
    await act(async () => {
      root.render(
        <BottomScreenProviders>
          <BottomComposerScreen />
          {extra}
        </BottomScreenProviders>,
      );
    });
  }

  /**
   * The upper screen is on `agent-a`'s tab in the first workspace and the takeover shows a request
   * from `agentId`. Returns the tab the user left.
   */
  async function startTakeoverFrom(requesting: string, options: { subagents?: Agent[] } = {}) {
    const agents = [
      testAgent("agent-a", { title: "Agent A" }),
      testAgent("agent-b", { title: "Agent B" }),
      testAgent("agent-c", { title: "Agent C", workspaceId: workspaceTwo }),
      ...(options.subagents ?? []),
    ];
    installSession(agents, client);
    const original = openAgentTab(workspaceOne, "agent-a");
    releaseVisible = publish(workspaceOne);
    activateDual();
    await renderSurface();
    expect(focusedTabId(workspaceOne)).toBe(original);
    await act(async () => {
      setPermissions([permission(`${requesting}:request`, requesting)]);
    });
    return original;
  }

  it("shows a request from another tab, then returns to the tab the user left", async () => {
    const original = await startTakeoverFrom("agent-b");
    act(() => useConsoleTabStore.getState().setActiveTab("workspaces"));

    expect(node.querySelector('[data-testid="approval-takeover"]')).not.toBeNull();
    // The takeover navigated the upper screen to the asking agent...
    expect(focusedTabId(workspaceOne)).not.toBe(original);
    expect(consoleShell.mounts).toBe(1);

    await act(async () => {
      setPermissions([]);
    });

    // ...and giving it up puts the upper screen back where it was.
    expect(focusedTabId(workspaceOne)).toBe(original);
    // The lower screen's own tab selection is the user's, not part of the takeover's baseline.
    expect(useConsoleTabStore.getState().activeTab).toBe("workspaces");
    expect(navigation.workspace).toHaveBeenCalledWith({ serverId, workspaceId: workspaceOne });
    expect(consoleShell.mounts).toBe(1);
    expect(consoleShell.unmounts).toBe(0);
  });

  it("survives the gap before the requesting workspace is ready", async () => {
    readyGap.add("agent-c");
    const original = await startTakeoverFrom("agent-c");

    // The route has not landed: the surface has no workspace to draw and drops to its disabled dock.
    expect(node.querySelector('[data-testid="bottom-composer-disabled"]')).not.toBeNull();
    expect(consoleShell.mounts).toBe(1);
    expect(consoleShell.unmounts).toBe(0);

    await act(async () => {
      publish(workspaceTwo);
    });
    expect(focusedTabId(workspaceTwo)).not.toBeNull();
    expect(consoleShell.mounts).toBe(1);

    await act(async () => {
      setPermissions([]);
    });

    expect(focusedTabId(workspaceOne)).toBe(original);
    expect(consoleShell.mounts).toBe(1);
    expect(consoleShell.unmounts).toBe(0);
  });

  it("handles consecutive requests and still returns to where the user started", async () => {
    const original = await startTakeoverFrom("agent-b");
    expect(node.querySelectorAll('[data-testid="approval-takeover"]')).toHaveLength(1);

    await act(async () => {
      setPermissions([permission("agent-c:request", "agent-c")]);
    });
    expect(node.querySelector('[data-testid="approval-takeover-title"]')?.textContent).toContain(
      "Agent C",
    );

    await act(async () => {
      setPermissions([]);
    });

    expect(focusedTabId(workspaceOne)).toBe(original);
    expect(consoleShell.mounts).toBe(1);
  });

  it("does not undo a subagent the user picked from the track during the takeover", async () => {
    const original = await startTakeoverFrom("agent-b", {
      subagents: [testAgent("sub-b", { title: "Sub B", parentAgentId: "agent-b" })],
    });
    const focusedBefore = focusedTabId(workspaceOne);
    expect(focusedBefore).not.toBe(original);

    const row = node.querySelector<HTMLElement>('[data-testid="subagents-track-row-sub-b"]');
    expect(row).not.toBeNull();
    await act(async () => {
      row!.click();
    });
    expect(useApprovalTakeoverSelection.getState().userNavigationRevision).toBeGreaterThan(0);
    const subagentTab = focusedTabId(workspaceOne);
    expect(subagentTab).not.toBe(focusedBefore);

    await act(async () => {
      setPermissions([]);
    });

    // The user moved the upper screen themselves; the takeover must not take it back.
    expect(focusedTabId(workspaceOne)).toBe(subagentTab);
    expect(navigation.workspace).not.toHaveBeenCalled();
  });

  it("does not undo a subagent that lives in another workspace", async () => {
    const original = await startTakeoverFrom("agent-b", {
      subagents: [
        testAgent("sub-c", {
          title: "Sub C",
          parentAgentId: "agent-b",
          workspaceId: workspaceTwo,
        }),
      ],
    });

    const row = node.querySelector<HTMLElement>('[data-testid="subagents-track-row-sub-c"]');
    expect(row).not.toBeNull();
    await act(async () => {
      row!.click();
    });
    expect(navigation.agent).toHaveBeenCalledWith({ serverId, agentId: "sub-c" });
    const subagentTab = focusedTabId(workspaceTwo);
    expect(subagentTab).not.toBeNull();

    await act(async () => {
      setPermissions([]);
    });

    expect(focusedTabId(workspaceTwo)).toBe(subagentTab);
    expect(focusedTabId(workspaceOne)).not.toBe(original);
    expect(navigation.workspace).not.toHaveBeenCalled();
  });

  it("cancels open and queued confirmations instead of running them after the approval", async () => {
    await startTakeoverFrom("agent-b");
    const ran = vi.fn();
    const answers: boolean[] = [];

    const answer = async (label: string) => {
      const confirmed = await confirmBottomDialog({ title: "Detach subagent", message: label });
      answers.push(confirmed);
      if (confirmed) ran(label);
    };
    await act(async () => {
      void answer("Detach Sub B?");
      void answer("Archive Sub B?");
      await Promise.resolve();
    });
    expect(node.querySelector('[data-testid="bottom-confirm-dialog"]')).not.toBeNull();
    expect(answers).toHaveLength(0);

    // A second request arrives while the first confirmation is up.
    const keyboardDismiss = vi.spyOn(Keyboard, "dismiss");
    await act(async () => {
      setPermissions([
        permission("agent-b:first", "agent-b"),
        permission("agent-c:second", "agent-c"),
      ]);
      await Promise.resolve();
    });

    // Both the sheet on screen and the one waiting behind it settle cancelled, and the input the
    // user had open drops with them.
    expect(answers).toEqual([false, false]);
    expect(ran).not.toHaveBeenCalled();
    expect(node.querySelector('[data-testid="bottom-confirm-dialog"]')).toBeNull();
    expect(keyboardDismiss).toHaveBeenCalled();
    keyboardDismiss.mockRestore();
  });

  it("closes an open menu when the approval takes over", async () => {
    await startTakeoverFrom("agent-b");
    // An open popover on this surface joins the same registry as a sheet does.
    await renderSurface(
      <MenuRoot compactMode="popover">
        <MenuTrigger testID="probe-menu-trigger">probe menu</MenuTrigger>
      </MenuRoot>,
    );
    const trigger = node.querySelector<HTMLElement>('[data-testid="probe-menu-trigger"]')!;
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await act(async () => {
      trigger.click();
    });
    expect(trigger.getAttribute("aria-expanded")).toBe("true");

    await act(async () => {
      setPermissions([
        permission("agent-b:first", "agent-b"),
        permission("agent-c:second", "agent-c"),
      ]);
    });

    expect(
      node
        .querySelector<HTMLElement>('[data-testid="probe-menu-trigger"]')!
        .getAttribute("aria-expanded"),
    ).toBe("false");
  });

  it("closes an open model sheet when the approval takes over", async () => {
    const original = await startTakeoverFrom("agent-b");

    const trigger = node.querySelector<HTMLElement>('[data-testid="combined-model-selector"]');
    expect(trigger).not.toBeNull();
    await act(async () => {
      trigger!.click();
    });
    expect(node.querySelector('[data-testid="agent-controls-model-sheet"]')).not.toBeNull();

    await act(async () => {
      setPermissions([
        permission("agent-b:first", "agent-b"),
        permission("agent-c:second", "agent-c"),
      ]);
    });

    expect(node.querySelector('[data-testid="agent-controls-model-sheet"]')).toBeNull();

    await act(async () => {
      setPermissions([]);
    });
    // Cleared on the way in, and not reopened on the way out.
    expect(node.querySelector('[data-testid="agent-controls-model-sheet"]')).toBeNull();
    expect(focusedTabId(workspaceOne)).toBe(original);
  });
});
