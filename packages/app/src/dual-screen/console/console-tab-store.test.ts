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

  it("persists active tab across unmount simulation", () => {
    useConsoleTabStore.getState().setActiveTab("git");

    // Simulating component unmount/remount by reading store state directly
    const preservedTab = useConsoleTabStore.getState().activeTab;
    expect(preservedTab).toBe("git");
  });

  it("resets to 'home' on reset()", () => {
    useConsoleTabStore.getState().setActiveTab("files");
    expect(useConsoleTabStore.getState().activeTab).toBe("files");

    useConsoleTabStore.getState().reset();
    expect(useConsoleTabStore.getState().activeTab).toBe("home");
  });
});
