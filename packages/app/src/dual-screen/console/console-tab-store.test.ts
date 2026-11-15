import { hostProjectFromRoute } from "@/projects/host-project-model";
import { describe, expect, it, beforeEach } from "vitest";
import {
  migrateConsoleTabId,
  nextConsoleTabId,
  useConsoleTabStore,
  type ConsoleTabId,
} from "./console-tab-store";

const CONVERSATION = { serverId: "srv-1", workspaceId: "ws-1", agentId: "ag-1" };

describe("useConsoleTabStore", () => {
  beforeEach(() => {
    useConsoleTabStore.getState().reset();
  });

  it("steps through the bar's order for the pad's cross, wrapping at both ends (P2-30)", () => {
    expect(nextConsoleTabId("input", 1)).toBe("projects");
    expect(nextConsoleTabId("projects", 1)).toBe("status");
    expect(nextConsoleTabId("status", 1)).toBe("usage");
    expect(nextConsoleTabId("usage", 1)).toBe("more");
    // The right end wraps to the first tab; the "+" beside it is not one.
    expect(nextConsoleTabId("more", 1)).toBe("input");
    expect(nextConsoleTabId("input", -1)).toBe("more");
    expect(nextConsoleTabId("status", -1)).toBe("projects");
  });

  it("refuses to guess for a tab the bar does not draw", () => {
    // An id outside the bar's order means the tab union and `CONSOLE_TAB_IDS` have drifted apart.
    // Stepping in place would look like ← → pressing a key that does nothing, with no trace.
    const unlisted: string = "history";
    expect(() => nextConsoleTabId(unlisted as ConsoleTabId, 1)).toThrow(
      '"history" is not a tab of the lower screen',
    );
  });

  it("defaults to the 'input' tab", () => {
    expect(useConsoleTabStore.getState().activeTab).toBe("input");
    expect(useConsoleTabStore.getState().moreSubpage).toBeNull();
    expect(useConsoleTabStore.getState().conversation).toBeNull();
  });

  it("switches active tab", () => {
    useConsoleTabStore.getState().setActiveTab("projects");
    expect(useConsoleTabStore.getState().activeTab).toBe("projects");

    useConsoleTabStore.getState().setActiveTab("status");
    expect(useConsoleTabStore.getState().activeTab).toBe("status");

    useConsoleTabStore.getState().setActiveTab("usage");
    expect(useConsoleTabStore.getState().activeTab).toBe("usage");

    useConsoleTabStore.getState().setActiveTab("more");
    expect(useConsoleTabStore.getState().activeTab).toBe("more");

    useConsoleTabStore.getState().setActiveTab("input");
    expect(useConsoleTabStore.getState().activeTab).toBe("input");
  });

  it("notifies subscribers when activeTab changes", () => {
    const observed: string[] = [];
    const unsubscribe = useConsoleTabStore.subscribe((state) => {
      observed.push(state.activeTab);
    });

    useConsoleTabStore.getState().setActiveTab("projects");
    useConsoleTabStore.getState().setActiveTab("more");

    expect(observed).toEqual(["projects", "more"]);
    unsubscribe();
  });

  it("resets to 'input' on reset()", () => {
    useConsoleTabStore.getState().openMoreSubpage("git");
    expect(useConsoleTabStore.getState().activeTab).toBe("more");

    useConsoleTabStore.getState().reset();
    expect(useConsoleTabStore.getState().activeTab).toBe("input");
    expect(useConsoleTabStore.getState().moreSubpage).toBeNull();
  });

  it("opens 'more' but only remembers a subpage when told to", () => {
    useConsoleTabStore.getState().setActiveTab("more");
    expect(useConsoleTabStore.getState().moreSubpage).toBeNull();

    useConsoleTabStore.getState().openMoreSubpage("git");
    expect(useConsoleTabStore.getState().activeTab).toBe("more");
    expect(useConsoleTabStore.getState().moreSubpage).toBe("git");

    useConsoleTabStore.getState().setMoreSubpage(null);
    expect(useConsoleTabStore.getState().moreSubpage).toBeNull();
  });

  it("drops the 'more' subpage whenever a tab is selected", () => {
    useConsoleTabStore.getState().openMoreSubpage("git");

    // Inside the Git page, pressing the "more" tab itself goes back to its list.
    useConsoleTabStore.getState().setActiveTab("more");
    expect(useConsoleTabStore.getState().activeTab).toBe("more");
    expect(useConsoleTabStore.getState().moreSubpage).toBeNull();

    useConsoleTabStore.getState().openMoreSubpage("files");
    useConsoleTabStore.getState().setActiveTab("input");
    expect(useConsoleTabStore.getState().activeTab).toBe("input");
    expect(useConsoleTabStore.getState().moreSubpage).toBeNull();
  });

  it("migrates the P2-20 tab ids to 'input'", () => {
    for (const legacyTabId of ["home", "workspaces", "files", "new_agent", "git"] as const) {
      expect(migrateConsoleTabId(legacyTabId)).toBe("input");
      useConsoleTabStore.getState().setActiveTab(legacyTabId);
      expect(useConsoleTabStore.getState().activeTab).toBe("input");
    }
  });

  it("keeps the P2-23 tab ids as they are", () => {
    for (const tabId of ["input", "projects", "status", "usage", "more"] as const) {
      expect(migrateConsoleTabId(tabId)).toBe(tabId);
    }
  });

  it("opens a conversation without changing the tab it was entered from", () => {
    useConsoleTabStore.getState().setActiveTab("projects");
    useConsoleTabStore.getState().openConversation(CONVERSATION);

    expect(useConsoleTabStore.getState().conversation).toEqual(CONVERSATION);
    expect(useConsoleTabStore.getState().activeTab).toBe("projects");

    useConsoleTabStore.getState().closeConversation();
    expect(useConsoleTabStore.getState().conversation).toBeNull();
    expect(useConsoleTabStore.getState().activeTab).toBe("projects");
  });

  it("drops the conversation whenever a tab is selected or a 'more' page opens", () => {
    useConsoleTabStore.getState().openConversation(CONVERSATION);
    useConsoleTabStore.getState().setActiveTab("status");
    expect(useConsoleTabStore.getState().conversation).toBeNull();

    useConsoleTabStore.getState().openConversation(CONVERSATION);
    useConsoleTabStore.getState().openMoreSubpage("git");
    expect(useConsoleTabStore.getState().conversation).toBeNull();

    useConsoleTabStore.getState().openConversation(CONVERSATION);
    useConsoleTabStore.getState().reset();
    expect(useConsoleTabStore.getState().conversation).toBeNull();
  });

  it("opens the workspace picker without changing the tab it was entered from", () => {
    useConsoleTabStore.getState().setActiveTab("projects");
    useConsoleTabStore.getState().openNewAgentPicker();

    expect(useConsoleTabStore.getState().newAgentPicker).toBe(true);
    expect(useConsoleTabStore.getState().activeTab).toBe("projects");

    useConsoleTabStore.getState().closeNewAgentPicker();
    expect(useConsoleTabStore.getState().newAgentPicker).toBe(false);
    expect(useConsoleTabStore.getState().activeTab).toBe("projects");
  });

  it("drops the workspace picker whenever a tab is selected, a page opens or it resets", () => {
    useConsoleTabStore.getState().openNewAgentPicker();
    useConsoleTabStore.getState().setActiveTab("input");
    expect(useConsoleTabStore.getState().newAgentPicker).toBe(false);

    useConsoleTabStore.getState().openNewAgentPicker();
    useConsoleTabStore.getState().openMoreSubpage("git");
    expect(useConsoleTabStore.getState().newAgentPicker).toBe(false);

    useConsoleTabStore.getState().openNewAgentPicker();
    useConsoleTabStore.getState().openConversation(CONVERSATION);
    expect(useConsoleTabStore.getState().newAgentPicker).toBe(false);

    useConsoleTabStore.getState().openNewAgentPicker();
    useConsoleTabStore.getState().reset();
    expect(useConsoleTabStore.getState().newAgentPicker).toBe(false);
  });
});

it("keeps the tab, project and return focus while a new workspace page is open", () => {
  useConsoleTabStore.getState().reset();
  useConsoleTabStore.getState().setActiveTab("projects");
  const project = hostProjectFromRoute({
    serverId: "host",
    projectId: "project",
    sourceDirectory: "/repo",
  })!;
  useConsoleTabStore.getState().openBottomNewWorkspace({
    serverId: "host",
    project,
    source: "projects",
    sourceFocusId: "project-row",
  });
  const open = useConsoleTabStore.getState();
  expect(open.activeTab).toBe("projects");
  expect(open.newWorkspace).toMatchObject({
    serverId: "host",
    project,
    source: "projects",
    sourceFocusId: "project-row",
  });
  open.newWorkspace!.setup.chooseIsolation("worktree");
  open.newWorkspace!.setup.chooseBase({
    kind: "branch",
    name: "dev",
    refName: "refs/heads/dev",
    accessibilityLabel: "dev",
  });
  expect(open.newWorkspace!.setup.getSnapshot()).toMatchObject({
    manualIsolation: "worktree",
    pickerSelection: { selectedItem: { refName: "refs/heads/dev" } },
  });
  open.closeBottomNewWorkspace();
  expect(useConsoleTabStore.getState()).toMatchObject({
    activeTab: "projects",
    newWorkspace: null,
    returnFocusId: "project-row",
  });
});
