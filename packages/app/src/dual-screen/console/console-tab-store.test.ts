import { describe, expect, it, beforeEach } from "vitest";
import { migrateConsoleTabId, useConsoleTabStore } from "./console-tab-store";

describe("useConsoleTabStore", () => {
  beforeEach(() => {
    useConsoleTabStore.getState().reset();
  });

  it("defaults to the 'input' tab", () => {
    expect(useConsoleTabStore.getState().activeTab).toBe("input");
    expect(useConsoleTabStore.getState().moreSubpage).toBeNull();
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
});
