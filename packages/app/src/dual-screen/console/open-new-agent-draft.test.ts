import { describe, expect, it, beforeEach, vi } from "vitest";
import type { OpenWorkspaceTabInput } from "@/stores/workspace-layout-store";

// The "+" goes through the routing layer, whose draft allocation is the real `prepareWorkspaceTab`
// (`@/utils/prepare-workspace-tab`): only the tab store write is faked, so this suite covers the
// part that decides the draft id.
const { openTabMock } = vi.hoisted(() => ({
  openTabMock: vi.fn<(input: OpenWorkspaceTabInput) => string | null>(),
}));

vi.mock("@/stores/navigation-active-workspace-store", async () => {
  const { prepareWorkspaceTab } = await import("@/utils/prepare-workspace-tab");
  return {
    navigateToWorkspace: (input: {
      serverId: string;
      workspaceId: string;
      target: OpenWorkspaceTabInput["target"];
    }) => prepareWorkspaceTab(input, { openTab: openTabMock }),
  };
});

import { useConsoleTabStore } from "./console-tab-store";
import { openNewAgentDraft, startNewAgentFromConsole } from "./open-new-agent-draft";

describe("openNewAgentDraft", () => {
  beforeEach(() => {
    openTabMock.mockReset();
    openTabMock.mockReturnValue("tab-1");
  });

  it("opens a draft tab in the selection's workspace", () => {
    openNewAgentDraft({ serverId: "srv-1", workspaceId: "ws-1" });

    expect(openTabMock).toHaveBeenCalledTimes(1);
    const opened = openTabMock.mock.calls[0][0];
    expect(opened.workspaceKey).toBe("srv-1:ws-1");
    expect(opened.intent).toBe("reveal");
    expect(opened.target.kind).toBe("draft");
  });

  it("allocates a fresh draft id on every press", () => {
    openNewAgentDraft({ serverId: "srv-1", workspaceId: "ws-1" });
    openNewAgentDraft({ serverId: "srv-1", workspaceId: "ws-1" });

    expect(openTabMock).toHaveBeenCalledTimes(2);
    const draftIds = openTabMock.mock.calls.map((call) => {
      const target = call[0].target;
      return target.kind === "draft" ? target.draftId : null;
    });

    expect(draftIds).not.toContain("new");
    expect(draftIds[0]).toBeTruthy();
    expect(draftIds[1]).toBeTruthy();
    expect(draftIds[0]).not.toBe(draftIds[1]);
  });
});

describe("startNewAgentFromConsole", () => {
  beforeEach(() => {
    openTabMock.mockReset();
    openTabMock.mockReturnValue("tab-1");
    useConsoleTabStore.getState().reset();
  });

  it("closes the conversation page the lower screen was on", () => {
    useConsoleTabStore.getState().openConversation({
      serverId: "srv-1",
      workspaceId: "ws-1",
      agentId: "agt-1",
    });
    startNewAgentFromConsole({ serverId: "srv-1", workspaceId: "ws-1" });
    expect(useConsoleTabStore.getState().conversation).toBeNull();
    expect(openTabMock).toHaveBeenCalledTimes(1);
  });

  it("opens the draft and parks the console on its input tab when a workspace is shown", () => {
    useConsoleTabStore.getState().setActiveTab("more");
    startNewAgentFromConsole({ serverId: "srv-1", workspaceId: "ws-1" });
    expect(openTabMock).toHaveBeenCalledTimes(1);
    expect(useConsoleTabStore.getState().activeTab).toBe("input");
    expect(useConsoleTabStore.getState().newAgentPicker).toBe(false);
  });

  it("asks which workspace first when the upper screen shows none", () => {
    useConsoleTabStore.getState().openConversation({
      serverId: "srv-1",
      workspaceId: "ws-1",
      agentId: "agt-1",
    });
    startNewAgentFromConsole(null);
    expect(openTabMock).not.toHaveBeenCalled();
    expect(useConsoleTabStore.getState().newAgentPicker).toBe(true);
    expect(useConsoleTabStore.getState().conversation).toBeNull();
  });
});
