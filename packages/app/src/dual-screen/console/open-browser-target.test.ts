import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { DaemonClient } from "@getpaseo/client/internal/daemon-client";
import { __setThorDualActiveForTest } from "@/dual-top-clean";
import { i18n } from "@/i18n/i18next";
import { BLANK_BROWSER_URL } from "@/dual-top-pages";
import { useBrowserStore } from "@/desktop/browser/store";
import { useSessionStore, type Agent } from "@/stores/session-store";
import {
  collectAllTabs,
  useWorkspaceLayoutStore,
  type OpenWorkspaceTabInput,
} from "@/stores/workspace-layout-store";
import { resolveBottomComposerTarget } from "@/workspace-tabs/bottom-composer-target";
import { openUpperBrowserAddressTarget } from "./open-browser-target";
import { useBrowserAddressEditStore } from "../top/browser-address-edit";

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

function browserTab() {
  const layout = useWorkspaceLayoutStore.getState().layoutByWorkspace[WORKSPACE_KEY];
  const tabs = layout ? collectAllTabs(layout.root) : [];
  return tabs.find((tab) => tab.target.kind === "browser") ?? null;
}

beforeEach(() => {
  __setThorDualActiveForTest(true);
  useWorkspaceLayoutStore.setState({ layoutByWorkspace: {} });
  useBrowserStore.setState({ browsersById: {} });
  useBrowserAddressEditStore.setState({ pendingBrowserId: null });
  useSessionStore.setState({ agentLastActivity: new Map() });
});

afterEach(() => {
  __setThorDualActiveForTest(null);
});

describe("openUpperBrowserAddressTarget", () => {
  it("opens a blank tab bound to the agent the upper screen was showing", () => {
    openTab({
      workspaceKey: WORKSPACE_KEY,
      target: { kind: "agent", agentId: "a" },
      intent: "reveal",
    });

    const result = openUpperBrowserAddressTarget(WORKSPACE);

    expect(result.opened).toBe(true);
    const tab = browserTab();
    if (!tab || tab.target.kind !== "browser") throw new Error("no browser tab was opened");
    // A tab that is only a place to type an address loads nothing and names itself.
    expect(result.browserId).toBe(tab.target.browserId);
    const record = useBrowserStore.getState().browsersById[tab.target.browserId];
    expect(record?.url).toBe(BLANK_BROWSER_URL);
    expect(record?.title).toBe(i18n.t("console.browser.openUrl"));
    // The lower editor replies to the agent this tab was opened over (P2-UX D2).
    const layout = useWorkspaceLayoutStore.getState().layoutByWorkspace[WORKSPACE_KEY];
    expect(resolveBottomComposerTarget(layout)).toEqual({
      kind: "agent",
      tabId: tab.tabId,
      agentId: "a",
    });
  }, 30000);

  it("asks the address bar of the tab it just opened to open for typing", () => {
    const result = openUpperBrowserAddressTarget(WORKSPACE);
    expect(useBrowserAddressEditStore.getState().pendingBrowserId).toBe(result.browserId);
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

    openUpperBrowserAddressTarget(WORKSPACE);

    const layout = useWorkspaceLayoutStore.getState().layoutByWorkspace[WORKSPACE_KEY];
    expect(resolveBottomComposerTarget(layout)).toMatchObject({ kind: "agent", agentId: "newest" });
  }, 30000);

  it("opens nothing while the upper screen shows no workspace", () => {
    expect(openUpperBrowserAddressTarget()).toEqual({ opened: false, browserId: null });
    expect(useBrowserStore.getState().browsersById).toEqual({});
    expect(useBrowserAddressEditStore.getState().pendingBrowserId).toBeNull();
  }, 30000);
});
