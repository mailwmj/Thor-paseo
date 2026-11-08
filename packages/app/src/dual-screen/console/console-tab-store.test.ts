import { describe, expect, it, beforeEach } from "vitest";
import { useConsoleTabStore } from "./console-tab-store";

describe("useConsoleTabStore", () => {
  beforeEach(() => {
    useConsoleTabStore.getState().reset();
  });

  it("defaults to 'home' tab", () => {
    expect(useConsoleTabStore.getState().activeTab).toBe("home");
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
});
