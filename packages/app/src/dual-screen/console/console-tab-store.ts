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

/** The P2-20 tabs. Anything written by an older build is one of these. */
export type ConsoleLegacyTabId = "home" | "workspaces" | "files" | "new_agent" | "git";

/** Tab ids the store accepts: this build's tabs, plus the ones an older build could have left. */
export type ConsoleTabIdInput = ConsoleTabId | ConsoleLegacyTabId;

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
 * Maps any tab id to a tab of this build. Every P2-20 tab lands on "input": it is the default
 * surface, and the two tool tabs that survived the re-layout are reached from "more" now.
 */
export function migrateConsoleTabId(tabId: ConsoleTabIdInput): ConsoleTabId {
  return isConsoleTabId(tabId) ? tabId : DEFAULT_TAB;
}

/**
 * Manages the active tab for the bottom-screen console shell.
 * Persists in memory so unmounting and remounting the bottom screen keeps the selected tab.
 */
export const useConsoleTabStore = create<ConsoleTabState>((set) => ({
  activeTab: DEFAULT_TAB,
  moreSubpage: null,
  // A tab is always entered from the tab bar, which means its own surface: the subpage is reset
  // here, and `openMoreSubpage` is the only way to land inside one.
  setActiveTab: (tab) => set({ activeTab: migrateConsoleTabId(tab), moreSubpage: null }),
  openMoreSubpage: (subpage) => set({ activeTab: "more", moreSubpage: subpage }),
  setMoreSubpage: (subpage) => set({ moreSubpage: subpage }),
  reset: () => set({ activeTab: DEFAULT_TAB, moreSubpage: null }),
}));
