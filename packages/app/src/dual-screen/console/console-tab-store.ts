import { create } from "zustand";

/**
 * The lower-screen tabs, left to right (P2-UX §3b): pure input, projects, status, usage, more.
 * Files and Git moved into "more", so they are subpages now, not tabs.
 */
export type ConsoleTabId = "input" | "projects" | "status" | "usage" | "more";

/** The second-level pages behind "more". P2-26 renders them; this store only remembers which one. */
export type ConsoleMoreSubpage =
  | "files"
  | "git"
  | "hosts"
  | "history"
  | "search"
  | "schedules"
  | "settings";

const CONSOLE_TAB_IDS: readonly ConsoleTabId[] = ["input", "projects", "status", "usage", "more"];

/**
 * Tab ids accepted by the store. Kept as plain strings so a value from an older build still
 * type-checks at the boundary instead of being rejected by the compiler.
 */
export type ConsoleTabIdInput = ConsoleTabId | (string & {});

const DEFAULT_TAB: ConsoleTabId = "input";

export interface ConsoleTabState {
  activeTab: ConsoleTabId;
  moreSubpage: ConsoleMoreSubpage | null;
  setActiveTab: (tab: ConsoleTabIdInput) => void;
  /** Switches to "more" and remembers the subpage so P2-26 can open it directly. */
  openMoreSubpage: (subpage: ConsoleMoreSubpage) => void;
  setMoreSubpage: (subpage: ConsoleMoreSubpage | null) => void;
  reset: () => void;
}

function isConsoleTabId(value: string): value is ConsoleTabId {
  return (CONSOLE_TAB_IDS as readonly string[]).includes(value);
}

/**
 * Maps any tab id to a tab of this build. The P2-20 tabs ("home", "workspaces", "files",
 * "new_agent", "git") all land on "input": it is the default surface, and the two tool tabs that
 * survived the re-layout are reached from "more" now.
 */
export function migrateConsoleTabId(tabId: string): ConsoleTabId {
  return isConsoleTabId(tabId) ? tabId : DEFAULT_TAB;
}

/**
 * Manages the active tab for the bottom-screen console shell.
 * Persists in memory so unmounting and remounting the bottom screen keeps the selected tab.
 */
export const useConsoleTabStore = create<ConsoleTabState>((set) => ({
  activeTab: DEFAULT_TAB,
  moreSubpage: null,
  // The "more" tab is always entered from the tab bar, which means its list: `openMoreSubpage`
  // is the only way to arrive already inside a subpage.
  setActiveTab: (tab) => {
    const activeTab = migrateConsoleTabId(tab);
    set(activeTab === "more" ? { activeTab } : { activeTab, moreSubpage: null });
  },
  openMoreSubpage: (subpage) => set({ activeTab: "more", moreSubpage: subpage }),
  setMoreSubpage: (subpage) => set({ moreSubpage: subpage }),
  reset: () => set({ activeTab: DEFAULT_TAB, moreSubpage: null }),
}));
