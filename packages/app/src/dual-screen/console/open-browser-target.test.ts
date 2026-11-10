import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { DaemonClient } from "@getpaseo/client/internal/daemon-client";
import { __setThorDualActiveForTest } from "@/dual-top-clean";
import { useBrowserStore } from "@/desktop/browser/store";
import { useSessionStore, type Agent } from "@/stores/session-store";
import {
  collectAllTabs,
  useWorkspaceLayoutStore,
  type OpenWorkspaceTabInput,
} from "@/stores/workspace-layout-store";
import { resolveBottomComposerTarget } from "@/workspace-tabs/bottom-composer-target";
import { useRecentAddressStore } from "./browser-recent-store";
import { openBrowserTarget } from "./open-browser-target";

const SERVER_ID = "host";
const WORKSPACE_ID = "ws-1";
const WORKSPACE_KEY = `${SERVER_ID}:${WORKSPACE_ID}`;
const WORKSPACE = { serverId: SERVER_ID, workspaceId: WORKSPACE_ID };

function agent(id: string, lastActivityAt: Date): [string, Agent] {
  return [
    id,
    {
      serverId: SERVER_ID,
      id,
      provider: "codex",
      status: "idle",
      turn: { phase: "idle", cancellationRequestId: null },
      createdAt: lastActivityAt,
      updatedAt: lastActivityAt,
      lastUserMessageAt: null,
      lastActivityAt,
      capabilities: {
        supportsStreaming: true,
        supportsSessionPersistence: true,
        supportsDynamicModes: true,
        supportsMcpServers: true,
        supportsReasoningStream: true,
        supportsToolInvocations: true,
      },
      currentModeId: null,
      availableModes: [],
      pendingPermissions: [],
      persistence: null,
      runtimeInfo: undefined,
      lastUsage: undefined,
      lastError: null,
      title: id,
      cwd: "/repo",
      model: null,
      thinkingOptionId: null,
      requiresAttention: false,
      attentionReason: null,
      attentionTimestamp: null,
      archivedAt: null,
      background: undefined,
      workspaceId: WORKSPACE_ID,
      parentAgentId: null,
      labels: {},
    } as Agent,
  ];
}

function openTab(input: OpenWorkspaceTabInput) {
  return useWorkspaceLayoutStore.getState().openTab(input);
}

function focusedTabs() {
  const layout = useWorkspaceLayoutStore.getState().layoutByWorkspace[WORKSPACE_KEY];
  return layout ? collectAllTabs(layout.root) : [];
}

function browserTab() {
  return focusedTabs().find((tab) => tab.target.kind === "browser") ?? null;
}

beforeEach(() => {
  __setThorDualActiveForTest(true);
  useWorkspaceLayoutStore.setState({ layoutByWorkspace: {} });
  useBrowserStore.setState({ browsersById: {} });
  useRecentAddressStore.setState({ addresses: [] });
  useSessionStore.setState({ agentLastActivity: new Map() });
});

afterEach(() => {
  __setThorDualActiveForTest(null);
});

describe("openBrowserTarget", () => {
  it("opens a browser tab bound to the agent the upper screen was showing", () => {
    openTab({
      workspaceKey: WORKSPACE_KEY,
      target: { kind: "agent", agentId: "a" },
      intent: "reveal",
    });

    const result = openBrowserTarget("devbox.example.ts.net:3000", WORKSPACE);

    expect(result).toEqual({ opened: true, url: "http://devbox.example.ts.net:3000/" });
    const tab = browserTab();
    if (!tab || tab.target.kind !== "browser") throw new Error("no browser tab was opened");
    // The tab strip's label comes from the record; the lower editor's target from the binding.
    expect(useBrowserStore.getState().browsersById[tab.target.browserId]?.url).toBe(
      "http://devbox.example.ts.net:3000/",
    );
    const layout = useWorkspaceLayoutStore.getState().layoutByWorkspace[WORKSPACE_KEY];
    expect(resolveBottomComposerTarget(layout)).toEqual({
      kind: "agent",
      tabId: tab.tabId,
      agentId: "a",
    });
    expect(useRecentAddressStore.getState().addresses).toEqual([
      "http://devbox.example.ts.net:3000/",
    ]);
  }, 30000);

  it("falls back to the workspace's most recently active top-level agent", () => {
    // The upper screen shows a terminal, so there is no focused agent to bind to (P2-UX D2).
    useSessionStore.getState().initializeSession(SERVER_ID, null as unknown as DaemonClient);
    useSessionStore
      .getState()
      .setAgents(
        SERVER_ID,
        new Map([
          agent("older", new Date("2026-04-21T10:00:00.000Z")),
          agent("newest", new Date("2026-04-21T12:00:00.000Z")),
        ]),
      );
    openTab({
      workspaceKey: WORKSPACE_KEY,
      target: { kind: "terminal", terminalId: "t" },
      intent: "reveal",
    });

    openBrowserTarget("https://devbox.example.ts.net/app", WORKSPACE);

    const layout = useWorkspaceLayoutStore.getState().layoutByWorkspace[WORKSPACE_KEY];
    expect(resolveBottomComposerTarget(layout)?.kind).toBe("agent");
    expect(resolveBottomComposerTarget(layout)).toMatchObject({ agentId: "newest" });
  }, 30000);

  it("opens nothing for an address a browser tab cannot load", () => {
    openTab({
      workspaceKey: WORKSPACE_KEY,
      target: { kind: "agent", agentId: "a" },
      intent: "reveal",
    });

    expect(openBrowserTarget("mailto:someone@example.com", WORKSPACE)).toEqual({
      opened: false,
      url: null,
    });
    expect(browserTab()).toBeNull();
    expect(useRecentAddressStore.getState().addresses).toEqual([]);
  }, 30000);

  it("opens nothing while the upper screen shows no workspace", () => {
    expect(openBrowserTarget("https://devbox.example.ts.net/app")).toEqual({
      opened: false,
      url: "https://devbox.example.ts.net/app",
    });
    expect(useBrowserStore.getState().browsersById).toEqual({});
  }, 30000);
});
