/** @vitest-environment jsdom */
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

afterEach(() => cleanup());

/**
 * `AgentTracks` decides two things about the window it is in: which layout the plugin pills use,
 * and which form factor the panels open with. The lower screen's window is not the shared one, so
 * its composer hands the measured width over; the upper screen and single-screen mode pass nothing
 * and keep the window breakpoint.
 */
const state = vi.hoisted(() => ({
  windowCompact: false,
  pillsCompact: undefined as boolean | undefined,
}));

vi.mock("@/constants/layout", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useIsCompactFormFactor: () => state.windowCompact,
}));

vi.mock("@/plugins", async () => {
  const { createElement } = await import("react");
  return {
    PluginComposerPills: ({ compact }: { compact: boolean }) => {
      state.pillsCompact = compact;
      return createElement("div", {
        "data-testid": "plugin-pills",
        "data-compact": String(compact),
      });
    },
  };
});

vi.mock("@/background-work", () => ({
  BackgroundWorkTrack: () => null,
  createHostBackgroundWorkModel: () => ({
    subscribe: () => () => {},
    getSnapshot: () => ({}),
  }),
}));
vi.mock("@/composer/diff-stat-pill", () => ({ WorkspaceDiffStatPill: () => null }));
vi.mock("@/composer/task-list", () => ({ AgentTaskList: () => null }));
vi.mock("@/composer/tracks", async () => {
  const { createElement } = await import("react");
  return {
    ComposerTrackBar: ({ children }: { children?: React.ReactNode }) =>
      createElement("div", null, children),
  };
});
vi.mock("@/panels/pane-context", () => ({ usePaneContext: () => ({ tabId: "tab" }) }));
vi.mock("@/hooks/use-settings", () => ({
  useSettings: (selector: (settings: { openInSidePane: boolean }) => unknown) =>
    selector({ openInSidePane: false }),
}));
vi.mock("@/stores/session-store", () => {
  const store = (selector: (state: unknown) => unknown) =>
    selector({
      sessions: {
        host: { agents: new Map(), agentDetails: new Map(), agentTasks: new Map() },
      },
    });
  store.getState = () => ({ sessions: {} });
  return { useSessionStore: store };
});
vi.mock("@/subagents", () => ({
  useArchiveFinishedSubagents: () => ({
    archiveFinished: () => {},
    status: { kind: "idle" },
  }),
  useArchiveSubagent: () => () => {},
  useDetachSubagent: () => () => {},
  useSubagentSheetTab: () => () => null,
  useSubagentsForParent: () => [],
}));
vi.mock("@/subagents/parent", () => ({ ParentAgentPill: () => null }));
vi.mock("@/subagents/track", () => ({
  SubagentsTrack: () => null,
  BottomSubagentsTrack: () => null,
}));
vi.mock("@/dual-screen/overlays/bottom-confirm-dialog", () => ({
  confirmBottomDialog: () => Promise.resolve(false),
}));
vi.mock("@/workspace-tabs/model", () => ({
  buildWorkspaceTabPersistenceKey: () => "host:ws",
}));
vi.mock("@/workspace-tabs/open-beside", () => ({ openPreferredWorkspaceTarget: () => {} }));
vi.mock("@/workspace-tabs/open-supporting-view", () => ({ openComposerChanges: () => {} }));

import { AgentTracks } from "./agent-tracks";

function renderTracks(props: { compactLayout?: boolean } = {}) {
  render(
    <AgentTracks
      serverId="host"
      workspaceId="ws"
      agentId="agent"
      parentAgentId={null}
      isBottomSurface
      compactLayout={props.compactLayout}
    />,
  );
  return screen.getByTestId("plugin-pills");
}

beforeEach(() => {
  vi.stubGlobal("React", React);
  state.windowCompact = false;
  state.pillsCompact = undefined;
});

describe("track rail layout form factor", () => {
  it("lays the plugin pills out compact when the lower surface measured 538dp on a wide window", () => {
    const pills = renderTracks({ compactLayout: true });
    expect(pills.getAttribute("data-compact")).toBe("true");
    expect(state.pillsCompact).toBe(true);
  });

  it("keeps the window breakpoint on the upper screen and in single-screen mode", () => {
    expect(renderTracks().getAttribute("data-compact")).toBe("false");
    expect(state.pillsCompact).toBe(false);
  });

  it("still lays out compact from the window when the surface passes nothing", () => {
    state.windowCompact = true;
    expect(renderTracks().getAttribute("data-compact")).toBe("true");
  });
});
