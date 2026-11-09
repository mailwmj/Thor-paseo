import { create } from "zustand";

export type ConsoleTabId = "home" | "workspaces" | "files" | "new_agent" | "git" | "more";

/** The pages behind the "More" tab, in the order the tab lists them (P2-UX 3b). */
export type ConsoleMoreSubpage =
  | "files"
  | "git"
  | "hosts"
  | "history"
  | "search"
  | "schedules"
  | "settings";

export interface ConsoleTabState {
  activeTab: ConsoleTabId;
  /**
   * A "More" page another surface asked for (the diff-stat pill opens `git`). The More tab consumes
   * it on mount and clears it, so returning to the tab later starts on the entry list.
   */
  moreSubpage: ConsoleMoreSubpage | null;
  setActiveTab: (tab: ConsoleTabId) => void;
  setMoreSubpage: (subpage: ConsoleMoreSubpage | null) => void;
  reset: () => void;
}

const DEFAULT_TAB: ConsoleTabId = "home";

/**
 * Manages the active tab for the bottom-screen console shell.
 * Persists in memory so unmounting and remounting the bottom screen keeps the selected tab.
 */
export const useConsoleTabStore = create<ConsoleTabState>((set) => ({
  activeTab: DEFAULT_TAB,
  moreSubpage: null,
  setActiveTab: (tab) => set({ activeTab: tab }),
  setMoreSubpage: (subpage) => set({ moreSubpage: subpage }),
  reset: () => set({ activeTab: DEFAULT_TAB, moreSubpage: null }),
}));
