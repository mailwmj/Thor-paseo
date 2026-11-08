/** @vitest-environment jsdom */
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({ send: vi.fn() }));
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
vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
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
  Combobox: () => null,
  SearchInput: () => null,
  ComboboxItem: () => null,
  ComboboxEmpty: () => null,
}));
vi.mock("@/dual-screen/console", () => ({ ConsoleShell: () => <div>console</div> }));

import { BottomScreenProviders } from "@/dual-screen/bottom-screen-providers";
import { BottomComposerScreen } from "./bottom-composer";
import { ChatSurface } from "@/panels/agent-panel";
import { useDualScreenStore } from "@/dual-screen/dual-screen-store";
import { visibleWorkspaceStore } from "@/dual-screen/shared/visible-workspace";
import { useWorkspaceLayoutStore } from "@/stores/workspace-layout-store";
import { useSessionStore, type Agent, type SessionState } from "@/stores/session-store";
import { useDraftStore } from "@/stores/draft-store";
import { buildDraftStoreKey } from "@/stores/draft-keys";
import { i18n } from "@/i18n/i18next";

describe("bottom composer assembly", () => {
  it("mounts the real composer in the bottom provider tree", async () => {
    const serverId = "assembly-host";
    const workspaceId = "assembly-workspace";
    const agent = {
      id: "assembly-agent",
      serverId,
      title: "Assembly",
      cwd: "/repo",
      status: "idle",
      provider: "codex",
      turn: { phase: "idle", cancellationRequestId: null },
    } as Agent;
    const agentB = { ...agent, id: "assembly-agent-b", title: "B" };
    const empty = () => new Map();
    const session = {
      serverId,
      agents: new Map([
        [agent.id, agent],
        [agentB.id, agentB],
      ]),
      agentDetails: new Map(),
      workspaces: new Map(),
      projects: new Map(),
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
    } as unknown as SessionState;
    useSessionStore.setState({ sessions: { [serverId]: session }, agentLastActivity: new Map() });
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
    try {
      await act(async () => {
        root.render(
          <BottomScreenProviders>
            <BottomComposerScreen />
          </BottomScreenProviders>,
        );
      });
      expect(node.textContent).toContain("console");
      expect(node.querySelector('textarea, input, [contenteditable="true"]')).not.toBeNull();
      expect(node.querySelector('[placeholder="回复 Assembly"]')).not.toBeNull();
      const sendLabel = i18n.t("composer.input.sendMessage");
      const send = node.querySelector<HTMLButtonElement>(`[aria-label="${sendLabel}"]`);
      expect(send).not.toBeNull();
      await act(async () => {
        send!.click();
      });
      expect(request.send).toHaveBeenCalledTimes(1);
      expect(node.textContent).toContain("失败，点击重试");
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
        (button) => button.textContent?.includes("失败，点击重试"),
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
    } finally {
      await act(async () => root.unmount());
      release();
      useDualScreenStore.getState().reset();
    }
  }, 30000);
  it("mounts the original composer read-only for a terminal target", async () => {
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
      expect(node.querySelector('[data-testid="bottom-composer-disabled"]')).not.toBeNull();
      expect(node.querySelector('textarea, input, [contenteditable="true"]')).toBeNull();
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
});
