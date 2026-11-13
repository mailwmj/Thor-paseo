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
  return { send: vi.fn() };
});
vi.mock("@/runtime/host-runtime", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useHostRuntimeClient: () => ({
    sendAgentMessage: request.send,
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
vi.mock("@/components/ui/combobox", () => ({
  Combobox: ({
    open,
    onSelect,
    isCompactLayout,
  }: {
    open: boolean;
    onSelect: (id: string) => void;
    isCompactLayout?: boolean;
  }) => {
    const select = React.useCallback(() => onSelect("auto"), [onSelect]);
    return open ? (
      <button
        type="button"
        data-testid="mode-option"
        data-compact={String(isCompactLayout)}
        onClick={select}
      >
        Auto
      </button>
    ) : null;
  },
  SearchInput: () => null,
  ComboboxItem: () => null,
  ComboboxEmpty: () => null,
}));
vi.mock("@/dual-screen/console", () => ({ ConsoleShell: () => <div>console</div> }));

import { BottomScreenProviders } from "@/dual-screen/bottom-screen-providers";
import { AgentModeControl, useLiveAgentModeControl } from "@/composer/agent-controls/mode-control";
import { KeyboardShiftProvider } from "@/keyboard/shift";
import { WorkspaceScreen } from "@/screens/workspace/workspace-screen";
import { MobilePanelsProvider } from "@/mobile-panels/provider";
import { BottomComposerScreen } from "./bottom-composer";
import { ChatSurface } from "@/panels/agent-panel";
import { useDualScreenStore } from "@/dual-screen/dual-screen-store";
import { visibleWorkspaceStore } from "@/dual-screen/shared/visible-workspace";
import { useWorkspaceLayoutStore } from "@/stores/workspace-layout-store";
import { useSessionStore, type Agent, type SessionState } from "@/stores/session-store";
import { useDraftStore } from "@/stores/draft-store";
import { buildDraftStoreKey } from "@/stores/draft-keys";
import { i18n } from "@/i18n/i18next";
import { agentCommandsQueryKey } from "@/agent-commands/cache";
import { queryClient } from "@/data/query-client";
import { sharedRootInstances } from "@/dual-screen/shared/instances";
import { __setThorDualActiveForTest } from "@/dual-top-clean";
import { createWorkspaceLayoutStore, collectAllTabs } from "@/stores/workspace-layout-store";

describe("permission mode control", () => {
  const serverId = "mode-host";
  const setAgentMode = vi.fn().mockResolvedValue(undefined);
  const modeAgent = (id: string, availableModes: { id: string; label: string }[]) => ({
    id,
    provider: "codex",
    cwd: "/repo",
    currentModeId: availableModes[0]?.id ?? null,
    availableModes,
  });
  function LiveMode({ agentId }: { agentId: string }) {
    const control = useLiveAgentModeControl(serverId, agentId);
    return control ? (
      <AgentModeControl {...control} surface="sheet" isCompactLayout />
    ) : (
      <div data-testid="no-mode" />
    );
  }
  async function renderLiveMode(agentId: string) {
    const node = document.createElement("div");
    const root = createRoot(node);
    await act(async () =>
      root.render(
        <BottomScreenProviders>
          <LiveMode agentId={agentId} />
        </BottomScreenProviders>,
      ),
    );
    return { node, unmount: () => act(async () => root.unmount()) };
  }
  function seed() {
    useSessionStore.setState({
      sessions: {
        [serverId]: {
          serverId,
          client: { setAgentMode },
          agents: new Map<string, unknown>([
            [
              "with-modes",
              modeAgent("with-modes", [
                { id: "ask", label: "Ask" },
                { id: "auto", label: "Auto" },
              ]),
            ],
            ["no-modes", modeAgent("no-modes", [])],
          ]),
        } as unknown as SessionState,
      },
    });
  }

  it("selects a mode on the lower surface through the live agent chain, as a sheet", async () => {
    seed();
    setAgentMode.mockClear();
    const { node, unmount } = await renderLiveMode("with-modes");
    await act(async () => {
      node.querySelector<HTMLElement>('[data-testid="mode-control"]')!.click();
    });
    const option = node.querySelector<HTMLElement>('[data-testid="mode-option"]');
    expect(option?.getAttribute("data-compact")).toBe("true");
    await act(async () => {
      option!.click();
    });
    expect(setAgentMode).toHaveBeenCalledWith("with-modes", "auto");
    expect(node.querySelector('[data-testid="mode-option"]')).toBeNull();
    await unmount();
  });

  // Pi exposes no selectable modes (server `modes: []`), so the A6 fixture agent has no
  // permission-mode row to tap; the row must follow the agent, not appear for every agent.
  it("renders no mode control for an agent without modes", async () => {
    seed();
    const { node, unmount } = await renderLiveMode("no-modes");
    expect(node.querySelector('[data-testid="no-mode"]')).not.toBeNull();
    expect(node.querySelector('[data-testid="mode-control"]')).toBeNull();
    await unmount();
  });
});

/**
 * Card R-01: the resting dock is one line, and focusing the editor is what expands it again. The
 * test roots never enter the document, so jsdom's `focus()` cannot move focus; the focus event
 * itself is what the composer listens for.
 */
async function focusDockEditor(node: HTMLElement) {
  const editor = node.querySelector<HTMLElement>("textarea, input, [contenteditable='true']");
  if (!editor) throw new Error("the dock has no editor to focus");
  await act(async () => {
    editor.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
  });
}

describe("bottom composer assembly", () => {
  it("does not bind preview tabs while dual mode is off", () => {
    const store = createWorkspaceLayoutStore();
    const workspaceKey = "no-binding:workspace";
    __setThorDualActiveForTest(false);
    try {
      store
        .getState()
        .openTab({ workspaceKey, target: { kind: "agent", agentId: "a" }, intent: "reveal" });
      const file = store
        .getState()
        .openTab({ workspaceKey, target: { kind: "file", path: "a.ts" }, intent: "reveal" });
      expect(
        collectAllTabs(store.getState().layoutByWorkspace[workspaceKey]!.root).find(
          (tab) => tab.tabId === file,
        )?.state,
      ).toBeUndefined();
    } finally {
      __setThorDualActiveForTest(null);
    }
  });
  it("routes commands, retries and sends across the workspace and editor transitions", async () => {
    const serverId = "assembly-host";
    const workspaceId = "assembly-workspace";
    const agent = {
      id: "assembly-agent",
      serverId,
      title: "Assembly",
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
    } satisfies Agent;
    const agentB = { ...agent, id: "assembly-agent-b", title: "B" };
    const empty = () => new Map();
    const session = {
      serverId,
      agents: new Map([
        [agent.id, agent],
        [agentB.id, agentB],
      ]),
      agentDetails: new Map(),
      workspaces: new Map([
        [
          workspaceId,
          {
            id: workspaceId,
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
      agentStreamTail: new Map([
        [
          agent.id,
          [
            {
              kind: "assistant_message",
              id: "command-message",
              text: "Use [/inspect](/inspect)",
              timestamp: new Date(),
            },
          ],
        ],
      ]),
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
    } as unknown as SessionState;
    useSessionStore.setState({ sessions: { [serverId]: session }, agentLastActivity: new Map() });
    const release = visibleWorkspaceStore.publish({
      selection: { serverId, workspaceId },
      ready: true,
    });
    const tabId = useWorkspaceLayoutStore.getState().openTab({
      workspaceKey: `${serverId}:${workspaceId}`,
      target: { kind: "agent", agentId: agent.id },
      intent: "reveal",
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
    const editingSession = sharedRootInstances.sessions.get(
      `${serverId}:${workspaceId}`,
      tabId!,
      JSON.stringify({ kind: "agent", agentId: agent.id }),
      "chat",
    );
    queryClient.setQueryData(agentCommandsQueryKey({ serverId, agentId: agent.id }), [
      { name: "inspect", description: "Inspect", argumentHint: "" },
    ]);
    const draftKey = buildDraftStoreKey({ serverId, agentId: agent.id });
    useDraftStore.getState().saveDraftInput({
      draftKey,
      draft: {
        text: "hello assembly",
        attachments: [
          { kind: "workspace_file", path: "example.ts", selection: { kind: "whole_file" } },
        ],
      },
    });
    request.send.mockReset();
    request.send
      .mockRejectedValueOnce(new Error("request failed"))
      .mockRejectedValueOnce(new Error("retry failed"))
      .mockResolvedValueOnce(undefined);
    const node = document.createElement("div");
    const root = createRoot(node);
    const renderTree = (dual = true) => (
      <BottomScreenProviders>
        <div data-testid="upper-panel">
          <KeyboardShiftProvider>
            <MobilePanelsProvider>
              <WorkspaceScreen
                key={String(dual)}
                serverId={serverId}
                workspaceId={workspaceId}
                isRouteFocused
              />
            </MobilePanelsProvider>
          </KeyboardShiftProvider>
        </div>
        <BottomComposerScreen />
      </BottomScreenProviders>
    );
    __setThorDualActiveForTest(true);
    try {
      await act(async () => {
        root.render(renderTree());
      });
      const upper = node.querySelector('[data-testid="upper-panel"]')!;
      expect(upper.textContent).toContain("Assembly");
      expect(upper.textContent).toContain("/inspect");
      expect(upper.querySelector("textarea")).toBeNull();
      const upperBefore = upper.innerHTML;
      await act(async () => {
        editingSession.setFullscreen(true);
      });
      // The lower editor really is fullscreen, so the unchanged upper tree is a read-point result
      // rather than a state that never applied.
      expect(node.querySelector('[data-testid="composer-fullscreen"]')).not.toBeNull();
      expect(upper.innerHTML).toBe(upperBefore);
      await act(async () => {
        editingSession.setFullscreen(false);
      });
      expect(node.querySelector('[data-testid="composer-fullscreen"]')).toBeNull();
      expect(upper.innerHTML).toBe(upperBefore);
      expect(node.textContent).toContain("console");
      expect(node.querySelector('textarea, input, [contenteditable="true"]')).not.toBeNull();
      expect(
        node.querySelector(
          `[placeholder="${i18n.t("composer.bottom.reply", { agent: "Assembly" })}"]`,
        ),
      ).not.toBeNull();
      const sendLabel = i18n.t("composer.input.sendMessage");
      const send = node.querySelector<HTMLButtonElement>(`[aria-label="${sendLabel}"]`);
      expect(send).not.toBeNull();
      await act(async () => {
        send!.click();
      });
      expect(request.send).toHaveBeenCalledTimes(1);
      expect(node.textContent).toContain(i18n.t("composer.bottom.failed"));
      await act(async () => {
        useWorkspaceLayoutStore.getState().openTab({
          workspaceKey: `${serverId}:${workspaceId}`,
          target: { kind: "agent", agentId: agentB.id },
          intent: "reveal",
        });
      });
      await act(async () => {
        useWorkspaceLayoutStore.getState().openTab({
          workspaceKey: `${serverId}:${workspaceId}`,
          target: { kind: "agent", agentId: agent.id },
          intent: "reveal",
        });
      });
      const retry = Array.from(node.querySelectorAll<HTMLElement>('[role="button"]')).find(
        (button) => button.textContent?.includes(i18n.t("composer.bottom.failed")),
      );
      expect(retry).toBeDefined();
      await act(async () => {
        retry!.click();
      });
      expect(request.send).toHaveBeenCalledTimes(2);
      expect(request.send.mock.calls[1][0]).toBe(agent.id);
      expect(useDraftStore.getState().getDraftInput(draftKey)?.text).toBe("hello assembly");
      expect(useDraftStore.getState().getDraftInput(draftKey)?.attachments).toHaveLength(1);
      expect(node.textContent).toContain("retry failed");
      await act(async () => {
        retry!.click();
      });
      expect(request.send).toHaveBeenCalledTimes(3);
      expect(request.send.mock.calls[2][0]).toBe(agent.id);
      expect(useDraftStore.getState().getDraftInput(draftKey)?.text ?? "").toBe("");
      expect(useDraftStore.getState().getDraftInput(draftKey)?.attachments ?? []).toEqual([]);
      const editor = node.querySelector<HTMLTextAreaElement>("textarea");
      expect(editor?.value ?? "").toBe("");
      await act(async () => {
        const link = node.querySelector<HTMLAnchorElement>(
          '[data-testid="upper-panel"] a[href="/inspect"]',
        );
        expect(link).not.toBeNull();
        link!.click();
      });
      expect(editor?.value).toBe("/inspect ");
      let completeRequest!: () => void;
      request.send.mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            completeRequest = resolve;
          }),
      );
      await act(async () => {
        node.querySelector<HTMLButtonElement>(`[aria-label="${sendLabel}"]`)!.click();
      });
      expect(request.send).toHaveBeenCalledTimes(4);
      await act(async () => {
        useWorkspaceLayoutStore.getState().openTab({
          workspaceKey: `${serverId}:${workspaceId}`,
          target: { kind: "agent", agentId: agentB.id },
          intent: "reveal",
        });
      });
      await act(async () => {
        completeRequest();
      });
      expect(request.send).toHaveBeenCalledTimes(4);
      expect(request.send.mock.calls[3][0]).toBe(agent.id);
      await act(async () => {
        useWorkspaceLayoutStore.getState().openTab({
          workspaceKey: `${serverId}:${workspaceId}`,
          target: { kind: "agent", agentId: agent.id },
          intent: "reveal",
        });
      });
      expect(node.querySelectorAll("textarea")).toHaveLength(1);
      const bottomPlaceholder = `[placeholder="${i18n.t("composer.bottom.reply", { agent: "Assembly" })}"]`;
      const bottomEditorBeforeSuspend = node.querySelector(bottomPlaceholder);
      await act(async () => {
        __setThorDualActiveForTest(false);
        useDualScreenStore.getState().applySnapshot({
          sequence: 2,
          reason: "test",
          dual: {
            surfaceMounted: true,
            surfaceVisible: false,
            displayOn: true,
            foreground: true,
            displayId: 2,
            generation: 1,
            reason: "test",
          },
          metrics: { generation: 1, widthPx: 1240, heightPx: 1800, densityDpi: 369 },
          ime: { generation: 1, bottomPx: 0, densityDpi: 369 },
        });
        root.render(renderTree(false));
      });
      // Suspended, not closed: the top screen is on its own again, while the lower tree stays
      // mounted so its page and the composer's editing session survive the trip (P2-17).
      expect(node.querySelectorAll("textarea")).toHaveLength(2);
      expect(node.querySelector(bottomPlaceholder)).toBe(bottomEditorBeforeSuspend);
      const upperEditor = upper.querySelector<HTMLTextAreaElement>("textarea")!;
      expect(upperEditor).not.toBeNull();
      await act(async () => {
        const setter = Object.getOwnPropertyDescriptor(
          HTMLTextAreaElement.prototype,
          "value",
        )!.set!;
        setter.call(upperEditor, "single screen");
        upperEditor.dispatchEvent(new Event("input", { bubbles: true }));
        await new Promise((resolve) => setTimeout(resolve, 50));
      });
      expect(upperEditor.value).toBe("single screen");
      expect(useDraftStore.getState().getDraftInput(draftKey)?.text).toBe("single screen");
      // A surface that is really gone takes the lower tree with it; only then does the top screen
      // own the only editor.
      await act(async () => {
        useDualScreenStore.getState().applySnapshot({
          sequence: 3,
          reason: "test",
          dual: {
            surfaceMounted: false,
            surfaceVisible: false,
            displayOn: true,
            foreground: true,
            displayId: 2,
            generation: 1,
            reason: "test",
          },
          metrics: null,
          ime: { generation: 1, bottomPx: 0, densityDpi: 369 },
        });
        root.render(renderTree(false));
      });
      expect(node.querySelectorAll("textarea")).toHaveLength(1);
      expect(node.querySelector(bottomPlaceholder)).toBeNull();
      await act(async () => {
        __setThorDualActiveForTest(true);
        useDualScreenStore.getState().applySnapshot({
          sequence: 4,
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
        root.render(renderTree());
      });
      expect(node.querySelectorAll("textarea")).toHaveLength(1);
      expect(upper.querySelector("textarea")).toBeNull();
      expect(node.querySelector<HTMLTextAreaElement>("textarea")?.value).toBe("single screen");
    } finally {
      await act(async () => {
        root.unmount();
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      release();
      useDualScreenStore.getState().reset();
      __setThorDualActiveForTest(null);
    }
  }, 30000);
  it("keeps the attachment button on the lower composer", async () => {
    const serverId = "attach-host";
    const workspaceId = "attach-workspace";
    const agent = {
      id: "attach-agent",
      serverId,
      title: "Attach",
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
    } satisfies Agent;
    const empty = () => new Map();
    useSessionStore.setState({
      sessions: {
        [serverId]: {
          serverId,
          agents: new Map([[agent.id, agent]]),
          agentDetails: new Map(),
          workspaces: new Map([
            [
              workspaceId,
              {
                id: workspaceId,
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
    const release = visibleWorkspaceStore.publish({
      selection: { serverId, workspaceId },
      ready: true,
    });
    useWorkspaceLayoutStore.getState().openTab({
      workspaceKey: `${serverId}:${workspaceId}`,
      target: { kind: "agent", agentId: agent.id },
      intent: "reveal",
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
    try {
      await act(async () => {
        root.render(
          <BottomScreenProviders>
            <BottomComposerScreen />
          </BottomScreenProviders>,
        );
      });
      // The real agent composer, not the read-only stand-in: it has the recipient's placeholder.
      expect(node.querySelector("textarea, input, [contenteditable='true']")).not.toBeNull();
      expect(
        node.querySelector(
          `[placeholder="${i18n.t("composer.bottom.reply", { agent: agent.title })}"]`,
        ),
      ).not.toBeNull();
      // UX-v2 card F-05: the "+" stays on the lower composer. It was withheld for a while on the
      // belief that its sheet could not draw in that window; the device shows the sheet drawing
      // (the press dismisses the keyboard and the attachment rows come up from the bottom), so the
      // control is back and this test fails if it is dropped again. Card R-01 puts it on the
      // expanded dock, so the editor is focused first.
      await focusDockEditor(node);
      expect(node.querySelector('[data-testid="message-input-attach-button"]')).not.toBeNull();
    } finally {
      await act(async () => root.unmount());
      release();
      useDualScreenStore.getState().reset();
    }
  }, 30000);
  it("gives a terminal target its own key bar and line editor", async () => {
    const serverId = "terminal-host";
    const workspaceId = "terminal-workspace";
    useSessionStore.setState({ sessions: {} });
    const release = visibleWorkspaceStore.publish({
      selection: { serverId, workspaceId },
      ready: true,
    });
    useWorkspaceLayoutStore.getState().openTab({
      workspaceKey: `${serverId}:${workspaceId}`,
      target: { kind: "terminal", terminalId: "terminal" },
      intent: "reveal",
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
    try {
      await act(async () => {
        root.render(
          <BottomScreenProviders>
            <BottomComposerScreen />
          </BottomScreenProviders>,
        );
      });
      // P2-10: a terminal target gets its own keys and line editor instead of the read-only stand-in.
      expect(node.querySelector('[data-testid="terminal-special-keys"]')).not.toBeNull();
      expect(node.querySelector('[data-testid="bottom-composer-disabled"]')).toBeNull();
      expect(node.querySelector('textarea, input, [contenteditable="true"]')).not.toBeNull();
    } finally {
      await act(async () => root.unmount());
      release();
      useDualScreenStore.getState().reset();
    }
  });
  it("removes the upper editor in dual mode and restores it in single-screen mode", async () => {
    const node = document.createElement("div");
    const root = createRoot(node);
    async function render(hideComposer: boolean) {
      await act(async () => {
        root.render(
          <BottomScreenProviders>
            <ChatSurface hideComposer={hideComposer} disabled={false} fullscreen={false}>
              <div>timeline</div>
              <input data-testid="upper-editor" />
              <div />
            </ChatSurface>
          </BottomScreenProviders>,
        );
      });
    }
    await render(true);
    expect(node.querySelector('[data-testid="upper-editor"]')).toBeNull();
    expect(node.textContent).toContain("timeline");
    await render(false);
    expect(node.querySelectorAll('[data-testid="upper-editor"]')).toHaveLength(1);
    await act(async () => root.unmount());
  });
  it("does not evaluate dual-screen modules when importing the upstream layout with the switch off", async () => {
    vi.resetModules();
    vi.stubEnv("EXPO_PUBLIC_THOR_DUAL", "0");
    const modules = Object.keys(import.meta.glob("../**/*.{ts,tsx}"));
    for (const path of modules) {
      vi.doMock(path, () => {
        throw new Error(`Unexpected dual-screen module: ${path}`);
      });
    }
    try {
      await expect(import("@/dual-screen/dual-screen-store")).rejects.toThrow();
      const layout = await import("@/stores/workspace-layout-store");
      expect(layout.createWorkspaceLayoutStore).toBeTypeOf("function");
    } finally {
      for (const path of modules) vi.doUnmock(path);
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  }, 30000);
  it("does not bind a preview when the feature is enabled but the surface is single-screen", async () => {
    vi.resetModules();
    vi.stubEnv("EXPO_PUBLIC_THOR_DUAL", "1");
    try {
      vi.doMock("@/dual-top-clean", () => ({ getIsThorDualActive: () => false }));
      const { createWorkspaceLayoutStore: createStore, collectAllTabs: allTabs } =
        await import("@/stores/workspace-layout-store");
      const store = createStore();
      const workspaceKey = "single:workspace";
      store
        .getState()
        .openTab({ workspaceKey, target: { kind: "agent", agentId: "a" }, intent: "reveal" });
      const file = store
        .getState()
        .openTab({ workspaceKey, target: { kind: "file", path: "a.ts" }, intent: "reveal" });
      expect(
        allTabs(store.getState().layoutByWorkspace[workspaceKey]!.root).find(
          (tab) => tab.tabId === file,
        )?.state,
      ).toBeUndefined();
    } finally {
      vi.doUnmock("@/dual-top-clean");
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  }, 30000);
});
