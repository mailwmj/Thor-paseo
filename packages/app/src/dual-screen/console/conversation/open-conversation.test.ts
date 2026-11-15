import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const layoutState: { layoutByWorkspace: Record<string, unknown> } = { layoutByWorkspace: {} };
vi.mock("@/stores/workspace-layout-store", () => ({
  useWorkspaceLayoutStore: { getState: () => layoutState },
}));

const sessionState: { sessions: Record<string, unknown> } = { sessions: {} };
vi.mock("@/stores/session-store", () => ({
  useSessionStore: { getState: () => sessionState },
}));

import type { WorkspaceLayout } from "@/stores/workspace-layout-actions";
import { useConsoleTabStore } from "../console-tab-store";
import { useTopTabFlashStore } from "./flash";
import { isAgentShownOnTop, openBottomConversation } from "./open-conversation";
import { createAgentFixture } from "./conversation-test-fixtures";
import { visibleWorkspaceStore } from "../../shared/visible-workspace";

const SERVER_ID = "srv-1";
const WORKSPACE_ID = "ws-1";
const AGENT_ID = "ag-1";

function layoutWithFocusedAgent(agentId: string): WorkspaceLayout {
  return {
    root: {
      kind: "pane",
      pane: {
        id: "main",
        tabIds: [agentId],
        focusedTabId: agentId,
        tabs: [{ tabId: agentId, target: { kind: "agent", agentId }, createdAt: 1 }],
      },
    },
    focusedPaneId: "main",
  } as WorkspaceLayout;
}

describe("openBottomConversation", () => {
  let releaseVisibleWorkspace: (() => void) | null = null;

  function publishUpperWorkspace(agentId: string) {
    layoutState.layoutByWorkspace = {
      [`${SERVER_ID}:${WORKSPACE_ID}`]: layoutWithFocusedAgent(agentId),
    };
    releaseVisibleWorkspace?.();
    releaseVisibleWorkspace = visibleWorkspaceStore.publish({
      selection: { serverId: SERVER_ID, workspaceId: WORKSPACE_ID },
      ready: true,
    });
  }

  beforeEach(() => {
    useConsoleTabStore.getState().reset();
    useConsoleTabStore.getState().setActiveTab("projects");
    useTopTabFlashStore.getState().reset();
    layoutState.layoutByWorkspace = {};
    sessionState.sessions = {
      [SERVER_ID]: {
        agents: new Map([[AGENT_ID, createAgentFixture({ workspaceId: WORKSPACE_ID })]]),
        agentDetails: new Map(),
      },
    };
  });

  afterEach(() => {
    releaseVisibleWorkspace?.();
    releaseVisibleWorkspace = null;
  });

  it("opens another agent's conversation and leaves the lower tab and upper screen alone", () => {
    publishUpperWorkspace("ag-on-top");

    openBottomConversation({ serverId: SERVER_ID, agentId: AGENT_ID, workspaceId: WORKSPACE_ID });

    expect(useConsoleTabStore.getState().conversation).toEqual({
      serverId: SERVER_ID,
      workspaceId: WORKSPACE_ID,
      agentId: AGENT_ID,
    });
    expect(useConsoleTabStore.getState().activeTab).toBe("projects");
    expect(useTopTabFlashStore.getState().request).toBeNull();
  });

  it("opens the same agent the upper screen shows and flashes that tab", () => {
    // THOR(p2-29): declining here left the lower screen exactly as it was, which read as a row that
    // does not open (the "项目页点行打不开" report). The press opens the conversation; the flash on the
    // other screen stays as the second signal.
    publishUpperWorkspace(AGENT_ID);
    expect(isAgentShownOnTop({ serverId: SERVER_ID, agentId: AGENT_ID })).toBe(true);
    const log = vi.spyOn(console, "log").mockImplementation(() => {});

    openBottomConversation({ serverId: SERVER_ID, agentId: AGENT_ID, workspaceId: WORKSPACE_ID });

    expect(useConsoleTabStore.getState().conversation).toEqual({
      serverId: SERVER_ID,
      workspaceId: WORKSPACE_ID,
      agentId: AGENT_ID,
    });
    expect(useTopTabFlashStore.getState().request).toMatchObject({
      serverId: SERVER_ID,
      agentId: AGENT_ID,
    });
    // THOR(smallfix-1): the flash is drawn on the other screen, so the lower screen's own record of
    // which exit this press took is this line.
    expect(log).toHaveBeenCalledWith(
      `PaseoDual: conversation open server=${SERVER_ID} workspace=${WORKSPACE_ID} ` +
        `agent=${AGENT_ID} upper=flash`,
    );
    log.mockRestore();
  });

  it("remembers the project row when a new workspace conversation is closed", () => {
    openBottomConversation({
      serverId: SERVER_ID,
      agentId: AGENT_ID,
      workspaceId: WORKSPACE_ID,
      source: "projects",
      sourceFocusId: "project-row",
    });
    expect(useConsoleTabStore.getState().conversation).toMatchObject({
      source: "projects",
      sourceFocusId: "project-row",
    });
    useConsoleTabStore.getState().closeConversation();
    expect(useConsoleTabStore.getState()).toMatchObject({
      activeTab: "projects",
      conversation: null,
      returnFocusId: "project-row",
    });
  });

  it("resolves the workspace an entry without one belongs to", () => {
    openBottomConversation({ serverId: SERVER_ID, agentId: AGENT_ID });
    expect(useConsoleTabStore.getState().conversation?.workspaceId).toBe(WORKSPACE_ID);
  });

  it("opens nothing for an agent the session does not know", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});

    openBottomConversation({ serverId: SERVER_ID, agentId: "unknown" });

    expect(useConsoleTabStore.getState().conversation).toBeNull();
    expect(useTopTabFlashStore.getState().request).toBeNull();
    // A press that dies on a missing workspace has to say so: it is one of the two ways this screen
    // stays exactly as it was.
    expect(log).toHaveBeenCalledWith(
      `PaseoDual: conversation declined: workspace unknown server=${SERVER_ID} agent=unknown`,
    );
    log.mockRestore();
  });

  it("only treats the upper screen's focused tab as showing the agent", () => {
    publishUpperWorkspace("ag-on-top");
    expect(isAgentShownOnTop({ serverId: SERVER_ID, agentId: AGENT_ID })).toBe(false);
    expect(isAgentShownOnTop({ serverId: "other-srv", agentId: AGENT_ID })).toBe(false);
  });
});
