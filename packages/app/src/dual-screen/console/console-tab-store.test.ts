import { describe, expect, it, beforeEach } from "vitest";
import { useConsoleTabStore } from "./console-tab-store";

describe("useConsoleTabStore", () => {
  beforeEach(() => {
    useConsoleTabStore.getState().reset();
  });

  it("defaults to 'home' tab", () => {
    expect(useConsoleTabStore.getState().activeTab).toBe("home");
  });

  it("defaults to no requested More subpage", () => {
    expect(useConsoleTabStore.getState().moreSubpage).toBeNull();
  });

  it("switches active tab", () => {
    useConsoleTabStore.getState().setActiveTab("workspaces");
    expect(useConsoleTabStore.getState().activeTab).toBe("workspaces");

    useConsoleTabStore.getState().setActiveTab("files");
    expect(useConsoleTabStore.getState().activeTab).toBe("files");

    useConsoleTabStore.getState().setActiveTab("new_agent");
    expect(useConsoleTabStore.getState().activeTab).toBe("new_agent");

    useConsoleTabStore.getState().setActiveTab("git");
    expect(useConsoleTabStore.getState().activeTab).toBe("git");

    useConsoleTabStore.getState().setActiveTab("more");
    expect(useConsoleTabStore.getState().activeTab).toBe("more");

    useConsoleTabStore.getState().setActiveTab("home");
    expect(useConsoleTabStore.getState().activeTab).toBe("home");
  });

  it("notifies subscribers when activeTab changes", () => {
    const observed: string[] = [];
    const unsubscribe = useConsoleTabStore.subscribe((state) => {
      observed.push(state.activeTab);
    });

    useConsoleTabStore.getState().setActiveTab("workspaces");
    useConsoleTabStore.getState().setActiveTab("git");

    expect(observed).toEqual(["workspaces", "git"]);
    unsubscribe();
  });

  it("resets to 'home' on reset()", () => {
    useConsoleTabStore.getState().setActiveTab("files");
    expect(useConsoleTabStore.getState().activeTab).toBe("files");

    useConsoleTabStore.getState().reset();
    expect(useConsoleTabStore.getState().activeTab).toBe("home");
  });

  it("records and clears the requested More subpage", () => {
    useConsoleTabStore.getState().setMoreSubpage("git");
    expect(useConsoleTabStore.getState().moreSubpage).toBe("git");

    useConsoleTabStore.getState().setMoreSubpage(null);
    expect(useConsoleTabStore.getState().moreSubpage).toBeNull();
  });

  it("drops the requested More subpage on reset()", () => {
    useConsoleTabStore.getState().setMoreSubpage("git");

    useConsoleTabStore.getState().reset();
    expect(useConsoleTabStore.getState().moreSubpage).toBeNull();
    expect(useConsoleTabStore.getState().activeTab).toBe("home");
  });
});
