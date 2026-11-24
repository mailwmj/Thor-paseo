/** @vitest-environment jsdom */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const motionState = vi.hoisted(() => {
  Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
    configurable: true,
    value: () => null,
  });
  return { reduced: false };
});

vi.mock("@/runtime/host-runtime", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useHostRuntimeClient: () => ({
    sendAgentMessage: vi.fn(),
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
  useReducedMotion: () => motionState.reduced,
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

vi.mock("@gorhom/bottom-sheet", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useBottomSheetModal: () => ({ dismissAll: () => {} }),
}));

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

vi.mock("@/dual-screen/console", () => ({
  ConsoleShell: () => (
    <button type="button" data-testid="shell-focus-anchor">
      console
    </button>
  ),
}));

import { Animated } from "react-native";
import { BottomScreenRoot } from "@/dual-screen/bottom-screen-root";
import { COMPOSER_FOCUS_ID } from "./bottom-composer";
import { useConsoleTabStore } from "@/dual-screen/console/console-tab-store";
import { useDualScreenStore } from "@/dual-screen/dual-screen-store";
import { thorFocus } from "@/dual-screen/focus/focus-store";
import { applyThorKeyIntent } from "@/dual-screen/keys/apply-intent";
import { resolveThorKeyIntent } from "@/dual-screen/keys/key-table";
import { assignPadAction, DEFAULT_PAD_BINDINGS } from "@/dual-screen/keys/pad-bindings";
import { createThorKeyHandlers } from "@/dual-screen/keys/thor-key-handlers";
import { visibleWorkspaceStore } from "@/dual-screen/shared/visible-workspace";
import { cancelBottomEditorFocusRetry } from "./editor-focus";
import { i18n } from "@/i18n/i18next";
import { useSessionStore, type Agent, type SessionState } from "@/stores/session-store";
import { useWorkspaceLayoutStore } from "@/stores/workspace-layout-store";

const SERVER_ID = "hint-host";
const WORKSPACE_ID = "hint-workspace";
const WORKSPACE_KEY = `${SERVER_ID}:${WORKSPACE_ID}`;
const AGENT_ID = "hint-agent";

function seedDualSurfaceActive(): void {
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
    metrics: { generation: 1, widthPx: 1240, heightPx: 1080, densityDpi: 369 },
    ime: { generation: 1, bottomPx: 0, densityDpi: 369 },
  });
}

function seedLiveAgent(overrides?: Partial<Agent>): void {
  const agent = {
    id: AGENT_ID,
    serverId: SERVER_ID,
    title: "HintAgent",
    cwd: "/repo",
    status: "idle",
    provider: "codex",
    pendingPermissions: [],
    turn: { phase: "idle", cancellationRequestId: null },
    createdAt: new Date(),
    updatedAt: new Date(),
    lastUserMessageAt: null,
    lastActivityAt: new Date(),
    capabilities: {
      supportsStreaming: true,
      supportsSessionPersistence: true,
      supportsDynamicModes: false,
      supportsMcpServers: false,
      supportsReasoningStream: false,
      supportsToolInvocations: false,
    },
    currentModeId: null,
    availableModes: [],
    persistence: null,
    model: null,
    labels: {},
    parentAgentId: null,
    ...overrides,
  } satisfies Agent;
  const empty = () => new Map();
  useSessionStore.setState({
    sessions: {
      [SERVER_ID]: {
        serverId: SERVER_ID,
        agents: new Map([[agent.id, agent]]),
        agentDetails: new Map(),
        workspaces: new Map([
          [
            WORKSPACE_ID,
            {
              id: WORKSPACE_ID,
              projectId: "project",
              projectDisplayName: "Project",
              projectRootPath: "/repo",
              workspaceDirectory: "/repo",
              projectKind: "git",
              workspaceKind: "local_checkout",
              name: "main",
              status: "done",
              createdAt: null,
              lastUserMessageAt: null,
              statusEnteredAt: null,
              archivingAt: null,
              diffStat: null,
              scripts: [],
            },
          ],
        ]),
        projects: new Map(),
        agentTasks: empty(),
        pendingPermissions: empty(),
        queuedMessages: empty(),
        messageSubmissions: empty(),
        agentStreamTail: new Map(),
        agentStreamHead: empty(),
        agentTimelineCursor: empty(),
        agentTimelineHasOlder: empty(),
        agentTimelineHasNewer: empty(),
        agentTimelineOlderFetchInFlight: empty(),
        agentTimelineUnsettledTurn: empty(),
        agentHistorySyncGeneration: empty(),
        agentAuthoritativeHistoryApplied: empty(),
        initializingAgents: empty(),
        workspaceAgentActivity: empty(),
        restoringWorkspaces: empty(),
        fileExplorer: empty(),
      } as unknown as SessionState,
    },
    agentLastActivity: new Map(),
  });
}

function triggerFocusInputKey(
  keyName: string,
  bindings = DEFAULT_PAD_BINDINGS,
): ReturnType<typeof resolveThorKeyIntent> {
  const intent = resolveThorKeyIntent(
    {
      keyName,
      action: "down",
      repeatCount: 0,
      keyboardVisible: false,
      approvalVisible: false,
      overlayVisible: false,
      conversationOpen: false,
      moreSubpageOpen: false,
      terminal: null,
      terminalPassThrough: false,
      bottomTab: "input",
      focusVisible: false,
      focusOpenOnTop: false,
      readReminderCount: () => 0,
      focusTrapActive: false,
      browserCanGoBack: false,
    },
    bindings,
  );
  if (!intent) throw new Error(`Expected intent for ${keyName}`);
  const handlers = createThorKeyHandlers();
  applyThorKeyIntent(intent, handlers);
  return intent;
}

function hintLogLines(calls: unknown[][]): string[] {
  return calls
    .map(([message]) => message)
    .filter((message): message is string => typeof message === "string")
    .filter((message) => message.startsWith("PaseoDual: no-target hint "));
}

describe("bottom composer no-target focus-input hint (P2-60)", () => {
  let node: HTMLDivElement | null = null;
  let root: Root | null = null;
  let releaseVisible: (() => void) | null = null;

  beforeEach(() => {
    motionState.reduced = false;
    useConsoleTabStore.getState().reset();
    useWorkspaceLayoutStore.setState({ layoutByWorkspace: {} });
    useSessionStore.setState({ sessions: {}, agentLastActivity: new Map() });
    thorFocus.reset();
    seedDualSurfaceActive();
    node = document.createElement("div");
    document.body.appendChild(node);
    root = createRoot(node);
  });

  afterEach(async () => {
    cancelBottomEditorFocusRetry();
    if (root) {
      await act(async () => {
        root?.unmount();
      });
      root = null;
    }
    if (node) {
      node.remove();
      node = null;
    }
    releaseVisible?.();
    releaseVisible = null;
    useDualScreenStore.getState().reset();
    useConsoleTabStore.getState().reset();
    useWorkspaceLayoutStore.setState({ layoutByWorkspace: {} });
    useSessionStore.setState({ sessions: {}, agentLastActivity: new Map() });
    thorFocus.reset();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  async function mountBottomHost(): Promise<HTMLDivElement> {
    if (!root || !node) throw new Error("test container not initialized");
    await act(async () => {
      root!.render(<BottomScreenRoot />);
    });
    return node;
  }

  it("shakes the disabled composer on focus-input when there is no target, without changing focus or navigation", async () => {
    vi.useFakeTimers();
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const container = await mountBottomHost();

    const noTarget = container.querySelector<HTMLElement>(
      '[data-testid="bottom-composer-no-target"]',
    );
    const disabled = container.querySelector<HTMLElement>(
      '[data-testid="bottom-composer-disabled"]',
    );
    expect(noTarget).not.toBeNull();
    expect(disabled).not.toBeNull();
    expect(disabled?.textContent).toContain(i18n.t("composer.bottom.noTarget"));
    expect(noTarget?.getAttribute("data-shaking")).toBe("false");

    const anchor = container.querySelector<HTMLButtonElement>(
      '[data-testid="shell-focus-anchor"]',
    )!;
    anchor.focus();
    expect(document.activeElement).toBe(anchor);
    const focusBefore = thorFocus.getSnapshot();
    const textBefore = container.textContent;
    const sequenceSpy = vi.spyOn(Animated, "sequence");

    act(() => {
      const intent = triggerFocusInputKey("BUTTON_Y");
      expect(intent).toEqual({ kind: "focus-input" });
    });

    expect(noTarget?.getAttribute("data-shaking")).toBe("true");
    expect(sequenceSpy).toHaveBeenCalledTimes(1);
    expect(hintLogLines(logSpy.mock.calls)).toEqual([
      "PaseoDual: no-target hint state enabled=true confirmedNoTarget=true pageHidesDock=false hasSelection=false ready=false reduceMotion=false",
      "PaseoDual: no-target hint emit subscribers=1",
      "PaseoDual: no-target hint received enabled=true confirmedNoTarget=true pageHidesDock=false hasSelection=false ready=false reduceMotion=false played=true",
    ]);
    expect(document.activeElement).toBe(anchor);
    expect(thorFocus.getSnapshot()).toEqual(focusBefore);
    expect(container.textContent).toBe(textBefore);
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(useConsoleTabStore.getState().conversation).toBeNull();
    expect(useConsoleTabStore.getState().newWorkspace).toBeNull();
    expect(useConsoleTabStore.getState().newAgentPicker).toBe(false);
    expect(useConsoleTabStore.getState().activeTab).toBe("input");
    expect(useWorkspaceLayoutStore.getState().layoutByWorkspace).toEqual({});

    act(() => {
      vi.advanceTimersByTime(320);
    });
    expect(noTarget?.getAttribute("data-shaking")).toBe("false");

    // Any key rebound to focus-input triggers the same inline shake without re-logging unchanged state.
    const rebound = assignPadAction(DEFAULT_PAD_BINDINGS, "focus-input", "l1");
    expect(rebound.ok).toBe(true);
    if (!rebound.ok) throw new Error("expected rebound bindings");

    act(() => {
      const intent = triggerFocusInputKey("BUTTON_L1", rebound.bindings);
      expect(intent).toEqual({ kind: "focus-input" });
    });
    expect(noTarget?.getAttribute("data-shaking")).toBe("true");
    expect(sequenceSpy).toHaveBeenCalledTimes(2);
    expect(hintLogLines(logSpy.mock.calls)).toEqual([
      "PaseoDual: no-target hint state enabled=true confirmedNoTarget=true pageHidesDock=false hasSelection=false ready=false reduceMotion=false",
      "PaseoDual: no-target hint emit subscribers=1",
      "PaseoDual: no-target hint received enabled=true confirmedNoTarget=true pageHidesDock=false hasSelection=false ready=false reduceMotion=false played=true",
      "PaseoDual: no-target hint emit subscribers=1",
      "PaseoDual: no-target hint received enabled=true confirmedNoTarget=true pageHidesDock=false hasSelection=false ready=false reduceMotion=false played=true",
    ]);

    act(() => {
      vi.advanceTimersByTime(320);
    });
    expect(noTarget?.getAttribute("data-shaking")).toBe("false");
  });

  it("focuses the active editor without shaking when a reply target exists", async () => {
    seedLiveAgent();
    releaseVisible = visibleWorkspaceStore.publish({
      selection: { serverId: SERVER_ID, workspaceId: WORKSPACE_ID },
      ready: true,
    });
    useWorkspaceLayoutStore.getState().openTab({
      workspaceKey: WORKSPACE_KEY,
      target: { kind: "agent", agentId: AGENT_ID },
      intent: "reveal",
    });

    const container = await mountBottomHost();
    expect(container.querySelector('[data-testid="bottom-composer-disabled"]')).toBeNull();
    const editor = container.querySelector<HTMLTextAreaElement>("textarea");
    expect(editor).not.toBeNull();

    const anchor = container.querySelector<HTMLButtonElement>(
      '[data-testid="shell-focus-anchor"]',
    )!;
    anchor.focus();
    expect(document.activeElement).toBe(anchor);

    const sequenceSpy = vi.spyOn(Animated, "sequence");
    act(() => {
      triggerFocusInputKey("BUTTON_Y");
    });

    expect(document.activeElement).toBe(editor);
    expect(sequenceSpy).not.toHaveBeenCalled();
    expect(container.querySelector('[data-shaking="true"]')).toBeNull();
  });

  it("does not start the shake animation when reduceMotion is enabled", async () => {
    vi.useFakeTimers();
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    motionState.reduced = true;
    const container = await mountBottomHost();

    const noTarget = container.querySelector<HTMLElement>(
      '[data-testid="bottom-composer-no-target"]',
    );
    expect(noTarget).not.toBeNull();
    expect(noTarget?.getAttribute("data-shaking")).toBe("false");

    const sequenceSpy = vi.spyOn(Animated, "sequence");
    const timingSpy = vi.spyOn(Animated, "timing");

    act(() => {
      triggerFocusInputKey("BUTTON_Y");
    });

    expect(sequenceSpy).not.toHaveBeenCalled();
    expect(timingSpy).not.toHaveBeenCalled();
    expect(noTarget?.getAttribute("data-shaking")).toBe("false");
    expect(hintLogLines(logSpy.mock.calls)).toEqual([
      "PaseoDual: no-target hint state enabled=true confirmedNoTarget=true pageHidesDock=false hasSelection=false ready=false reduceMotion=true",
      "PaseoDual: no-target hint emit subscribers=0",
    ]);
  });

  it("does not replay a stale shake when the disabled composer remounts after a target closes", async () => {
    vi.useFakeTimers();
    seedLiveAgent();
    releaseVisible = visibleWorkspaceStore.publish({
      selection: { serverId: SERVER_ID, workspaceId: WORKSPACE_ID },
      ready: true,
    });

    const container = await mountBottomHost();
    const sequenceSpy = vi.spyOn(Animated, "sequence");

    act(() => {
      triggerFocusInputKey("BUTTON_Y");
    });
    expect(
      container
        .querySelector('[data-testid="bottom-composer-no-target"]')
        ?.getAttribute("data-shaking"),
    ).toBe("true");
    expect(sequenceSpy).toHaveBeenCalledTimes(1);

    // Opening a live agent unmounts EmptyDock.
    let tabId: string | null = null;
    await act(async () => {
      tabId = useWorkspaceLayoutStore.getState().openTab({
        workspaceKey: WORKSPACE_KEY,
        target: { kind: "agent", agentId: AGENT_ID },
        intent: "reveal",
      });
    });
    expect(container.querySelector('[data-testid="bottom-composer-disabled"]')).toBeNull();

    // Closing the tab remounts EmptyDock; it must mount calm with no replay.
    await act(async () => {
      useWorkspaceLayoutStore.getState().closeTab(WORKSPACE_KEY, tabId!);
    });
    const remounted = container.querySelector<HTMLElement>(
      '[data-testid="bottom-composer-no-target"]',
    );
    expect(remounted).not.toBeNull();
    expect(remounted?.getAttribute("data-shaking")).toBe("false");
    expect(sequenceSpy).toHaveBeenCalledTimes(1);
  });

  it("does not shake on focus-input when an agent target is selected but not yet hydrated", async () => {
    vi.useFakeTimers();
    // Session store has no hydrated agent snapshot yet (e.g. fetchAgent in flight).
    releaseVisible = visibleWorkspaceStore.publish({
      selection: { serverId: SERVER_ID, workspaceId: WORKSPACE_ID },
      ready: true,
    });
    useWorkspaceLayoutStore.getState().openTab({
      workspaceKey: WORKSPACE_KEY,
      target: { kind: "agent", agentId: AGENT_ID },
      intent: "reveal",
    });

    const container = await mountBottomHost();
    expect(container.querySelector('[data-testid="bottom-composer-disabled"]')).not.toBeNull();
    expect(container.textContent).not.toContain(i18n.t("composer.bottom.noTarget"));

    const sequenceSpy = vi.spyOn(Animated, "sequence");
    act(() => {
      triggerFocusInputKey("BUTTON_Y");
    });

    expect(sequenceSpy).not.toHaveBeenCalled();
    expect(container.querySelector('[data-shaking="true"]')).toBeNull();

    // Opening the lower conversation page for an unhydrated agent must also stay calm.
    await act(async () => {
      useConsoleTabStore.getState().openConversation({
        serverId: SERVER_ID,
        workspaceId: WORKSPACE_ID,
        agentId: AGENT_ID,
      });
    });
    act(() => {
      triggerFocusInputKey("BUTTON_Y");
    });

    expect(sequenceSpy).not.toHaveBeenCalled();
    expect(container.querySelector('[data-shaking="true"]')).toBeNull();
  });

  it("shakes on focus-input when EmptyDock shows noTarget while the upper workspace route is not ready", async () => {
    vi.useFakeTimers();
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    // Offline host / persisted workspace restored on upper screen: selection is set with
    // ready: false, so EmptyDock renders the "no target" copy and must still shake on Y (P2-60c).
    releaseVisible = visibleWorkspaceStore.publish({
      selection: { serverId: SERVER_ID, workspaceId: WORKSPACE_ID },
      ready: false,
    });

    const container = await mountBottomHost();
    const noTarget = container.querySelector<HTMLElement>(
      '[data-testid="bottom-composer-no-target"]',
    );
    expect(noTarget).not.toBeNull();
    expect(noTarget?.textContent).toContain(i18n.t("composer.bottom.noTarget"));
    expect(noTarget?.getAttribute("data-shaking")).toBe("false");

    const sequenceSpy = vi.spyOn(Animated, "sequence");
    act(() => {
      triggerFocusInputKey("BUTTON_Y");
    });

    expect(sequenceSpy).toHaveBeenCalledTimes(1);
    expect(noTarget?.getAttribute("data-shaking")).toBe("true");
    expect(hintLogLines(logSpy.mock.calls)).toEqual([
      "PaseoDual: no-target hint state enabled=true confirmedNoTarget=false pageHidesDock=false hasSelection=true ready=false reduceMotion=false",
      "PaseoDual: no-target hint emit subscribers=1",
      "PaseoDual: no-target hint received enabled=true confirmedNoTarget=false pageHidesDock=false hasSelection=true ready=false reduceMotion=false played=true",
    ]);

    act(() => {
      vi.advanceTimersByTime(320);
    });
    expect(noTarget?.getAttribute("data-shaking")).toBe("false");

    // Once the route finishes hydrating with genuinely no tabs, state updates and Y still shakes.
    await act(async () => {
      releaseVisible?.();
      releaseVisible = visibleWorkspaceStore.publish({
        selection: { serverId: SERVER_ID, workspaceId: WORKSPACE_ID },
        ready: true,
      });
    });
    act(() => {
      triggerFocusInputKey("BUTTON_Y");
    });

    expect(sequenceSpy).toHaveBeenCalledTimes(2);
    expect(noTarget?.getAttribute("data-shaking")).toBe("true");
    expect(hintLogLines(logSpy.mock.calls)).toEqual([
      "PaseoDual: no-target hint state enabled=true confirmedNoTarget=false pageHidesDock=false hasSelection=true ready=false reduceMotion=false",
      "PaseoDual: no-target hint emit subscribers=1",
      "PaseoDual: no-target hint received enabled=true confirmedNoTarget=false pageHidesDock=false hasSelection=true ready=false reduceMotion=false played=true",
      "PaseoDual: no-target hint state enabled=true confirmedNoTarget=true pageHidesDock=false hasSelection=true ready=true reduceMotion=false",
      "PaseoDual: no-target hint emit subscribers=1",
      "PaseoDual: no-target hint received enabled=true confirmedNoTarget=true pageHidesDock=false hasSelection=true ready=true reduceMotion=false played=true",
    ]);
  });

  it("does not shake on focus-input or focus activation for an archived agent", async () => {
    vi.useFakeTimers();
    seedLiveAgent({ archivedAt: new Date("2026-11-24T00:00:00Z") });
    releaseVisible = visibleWorkspaceStore.publish({
      selection: { serverId: SERVER_ID, workspaceId: WORKSPACE_ID },
      ready: true,
    });
    useWorkspaceLayoutStore.getState().openTab({
      workspaceKey: WORKSPACE_KEY,
      target: { kind: "agent", agentId: AGENT_ID },
      intent: "reveal",
    });

    const container = await mountBottomHost();
    expect(container.querySelector('[data-testid="bottom-composer-disabled"]')).not.toBeNull();
    expect(container.textContent).not.toContain(i18n.t("composer.bottom.noTarget"));

    const sequenceSpy = vi.spyOn(Animated, "sequence");
    act(() => {
      triggerFocusInputKey("BUTTON_Y");
    });

    expect(sequenceSpy).not.toHaveBeenCalled();
    expect(container.querySelector('[data-shaking="true"]')).toBeNull();

    // On a lower conversation page for an archived agent, pressing A on the composer focus stop
    // runs focusComposer() and must also stay silent without shaking.
    await act(async () => {
      useConsoleTabStore.getState().openConversation({
        serverId: SERVER_ID,
        workspaceId: WORKSPACE_ID,
        agentId: AGENT_ID,
      });
    });
    act(() => {
      thorFocus.move("down");
    });
    expect(thorFocus.getSnapshot().focusedId).toBe(COMPOSER_FOCUS_ID);
    act(() => {
      thorFocus.activate();
    });

    expect(sequenceSpy).not.toHaveBeenCalled();
    expect(container.querySelector('[data-shaking="true"]')).toBeNull();
  });

  it("keeps the dock hidden without shaking on more subpages and urlPrompt when no editable target exists, while preserving reveal with a target", async () => {
    vi.useFakeTimers();
    const container = await mountBottomHost();
    const sequenceSpy = vi.spyOn(Animated, "sequence");

    // More subpage with no target: pressing Y must neither reveal DisabledComposer nor shake.
    await act(async () => {
      useConsoleTabStore.getState().openMoreSubpage("files");
    });
    expect(container.querySelector('[data-testid="bottom-composer-disabled"]')).toBeNull();

    act(() => {
      triggerFocusInputKey("BUTTON_Y");
    });

    expect(container.querySelector('[data-testid="bottom-composer-disabled"]')).toBeNull();
    expect(sequenceSpy).not.toHaveBeenCalled();
    expect(container.querySelector('[data-shaking="true"]')).toBeNull();
    expect(useConsoleTabStore.getState().moreSubpage).toBe("files");

    // urlPrompt with no target: pressing Y must neither reveal DisabledComposer nor shake.
    await act(async () => {
      useConsoleTabStore.getState().setMoreSubpage(null);
      useConsoleTabStore.getState().openUrlPrompt();
    });
    expect(container.querySelector('[data-testid="bottom-composer-disabled"]')).toBeNull();

    act(() => {
      triggerFocusInputKey("BUTTON_Y");
    });

    expect(container.querySelector('[data-testid="bottom-composer-disabled"]')).toBeNull();
    expect(sequenceSpy).not.toHaveBeenCalled();
    expect(container.querySelector('[data-shaking="true"]')).toBeNull();
    expect(useConsoleTabStore.getState().urlPrompt).toBe(true);

    // More subpage with a live editable target: pressing Y still reveals the dock and focuses it.
    seedLiveAgent();
    releaseVisible = visibleWorkspaceStore.publish({
      selection: { serverId: SERVER_ID, workspaceId: WORKSPACE_ID },
      ready: true,
    });
    useWorkspaceLayoutStore.getState().openTab({
      workspaceKey: WORKSPACE_KEY,
      target: { kind: "agent", agentId: AGENT_ID },
      intent: "reveal",
    });
    await act(async () => {
      useConsoleTabStore.getState().closeUrlPrompt();
      useConsoleTabStore.getState().openMoreSubpage("files");
    });
    expect(container.querySelector("textarea")).toBeNull();

    await act(async () => {
      triggerFocusInputKey("BUTTON_Y");
    });

    const editor = container.querySelector<HTMLTextAreaElement>("textarea");
    expect(editor).not.toBeNull();
    expect(document.activeElement).toBe(editor);
    expect(sequenceSpy).not.toHaveBeenCalled();
    expect(container.querySelector('[data-shaking="true"]')).toBeNull();
  });
});
