/** @vitest-environment jsdom */
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

afterEach(() => cleanup());

/**
 * The diff-stat pill above the composer. On the lower screen it switches the lower console to its
 * Git tab; everywhere else it opens the Changes tab exactly as upstream does.
 */
const calls = vi.hoisted(() => ({
  openComposerChanges: vi.fn(),
  recordBottomUserNavigation: vi.fn(),
}));

vi.mock("@/constants/layout", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useIsCompactFormFactor: () => false,
}));
vi.mock("@/plugins", () => ({ PluginComposerPills: () => null }));
vi.mock("@/background-work", () => ({
  BackgroundWorkTrack: () => null,
  createHostBackgroundWorkModel: () => ({
    subscribe: () => () => {},
    getSnapshot: () => ({}),
  }),
}));
vi.mock("@/composer/diff-stat-pill", async () => {
  const { createElement } = await import("react");
  return {
    WorkspaceDiffStatPill: ({ onPress }: { onPress: () => void }) =>
      createElement("button", { type: "button", "data-testid": "diff-pill", onClick: onPress }),
  };
});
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
vi.mock("@/workspace-tabs/model", () => ({
  buildWorkspaceTabPersistenceKey: () => "host:ws",
}));
vi.mock("@/workspace-tabs/open-beside", () => ({ openPreferredWorkspaceTarget: () => {} }));
vi.mock("@/workspace-tabs/open-supporting-view", () => ({
  openComposerChanges: calls.openComposerChanges,
}));
// `showBottomGitTab` is a conditional `require` the unit project cannot resolve (see
// dual-overlays.test.ts); the stand-in runs the same store call it makes with the switch on.
vi.mock("@/dual-overlays", async () => {
  const { useConsoleTabStore } = await import("@/dual-screen/console/console-tab-store");
  return {
    confirmBottomDialog: undefined,
    recordBottomUserNavigation: calls.recordBottomUserNavigation,
    showBottomGitTab: () => useConsoleTabStore.getState().openMoreSubpage("git"),
  };
});

import { useConsoleTabStore } from "@/dual-screen/console/console-tab-store";
import { AgentTracks } from "./agent-tracks";

function renderTracks(isBottomSurface: boolean) {
  render(
    <AgentTracks
      serverId="host"
      workspaceId="ws"
      agentId="agent"
      parentAgentId={null}
      isBottomSurface={isBottomSurface}
    />,
  );
  fireEvent.click(screen.getByTestId("diff-pill"));
}

beforeEach(() => {
  vi.stubGlobal("React", React);
  calls.openComposerChanges.mockClear();
  calls.recordBottomUserNavigation.mockClear();
  useConsoleTabStore.getState().reset();
});

describe("diff-stat pill", () => {
  it("switches the lower console to the Git page of 'more' and opens nothing on the upper screen", () => {
    useConsoleTabStore.getState().setActiveTab("projects");
    renderTracks(true);
    expect(useConsoleTabStore.getState().activeTab).toBe("more");
    expect(useConsoleTabStore.getState().moreSubpage).toBe("git");
    expect(calls.openComposerChanges).not.toHaveBeenCalled();
    expect(calls.recordBottomUserNavigation).toHaveBeenCalledTimes(1);
  });

  it("opens the Changes tab as before when the surface is not the lower screen", () => {
    renderTracks(false);
    expect(calls.openComposerChanges).toHaveBeenCalledTimes(1);
    expect(calls.openComposerChanges).toHaveBeenCalledWith({
      isCompact: false,
      workspaceKey: "host:ws",
      preferences: false,
    });
    expect(useConsoleTabStore.getState().activeTab).toBe("input");
    expect(calls.recordBottomUserNavigation).not.toHaveBeenCalled();
  });
});
