import { create } from "zustand";

export type ConsoleTabId = "home" | "workspaces" | "files" | "new_agent" | "git";

export interface ConsoleTabState {
  activeTab: ConsoleTabId;
  setActiveTab: (tab: ConsoleTabId) => void;
  reset: () => void;
}

const DEFAULT_TAB: ConsoleTabId = "home";

/**
 * Manages the active tab for the bottom-screen console shell.
 * Persists in memory so unmounting and remounting the bottom screen keeps the selected tab.
 */
export const useConsoleTabStore = create<ConsoleTabState>((set) => ({
  activeTab: DEFAULT_TAB,
  setActiveTab: (tab) => set({ activeTab: tab }),
  reset: () => set({ activeTab: DEFAULT_TAB }),
}));
