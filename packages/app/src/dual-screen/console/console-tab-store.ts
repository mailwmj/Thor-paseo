import { create } from "zustand";
import { createNameId } from "mnemonic-id";
import { generateDraftId } from "@/stores/draft-keys";
import { getHostProjectId, type HostProjectListItem } from "@/projects/host-project-model";
import {
  createNewWorkspaceSetup,
  type NewWorkspaceSetup,
} from "@/screens/new-workspace/setup-model";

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

/** The bar's order, left to right. The "+" at its right end is not a tab. */
export const CONSOLE_TAB_IDS: readonly ConsoleTabId[] = [
  "input",
  "projects",
  "status",
  "usage",
  "more",
];

/**
 * The next tab in the bar's order, wrapping at both ends (P2-30: the pad's ← → on a free lower
 * screen). Tapping the tab this names is exactly what the press does, so the "+"-less cycle and a
 * touch cannot drift apart.
 *
 * A tab the bar does not draw has no neighbour to step to: the tab union and `CONSOLE_TAB_IDS` have
 * drifted apart, and stepping in place would leave ← → pressing a key that does nothing.
 */
export function nextConsoleTabId(tab: ConsoleTabId, delta: 1 | -1): ConsoleTabId {
  const index = CONSOLE_TAB_IDS.indexOf(tab);
  if (index < 0) throw new Error(`"${tab}" is not a tab of the lower screen`);
  const count = CONSOLE_TAB_IDS.length;
  return CONSOLE_TAB_IDS[(index + delta + count) % count];
}

/** The P2-20 tabs. Anything written by an older build is one of these. */
export type ConsoleLegacyTabId = "home" | "workspaces" | "files" | "new_agent" | "git";

/** Tab ids the store accepts: this build's tabs, plus the ones an older build could have left. */
export type ConsoleTabIdInput = ConsoleTabId | ConsoleLegacyTabId;

const DEFAULT_TAB: ConsoleTabId = "input";

/**
 * The agent the lower screen shows a conversation for (P2-27). Named in full because the page
 * belongs to the agent's workspace, not to the workspace the upper screen happens to show.
 */
export interface ConsoleConversation {
  serverId: string;
  workspaceId: string;
  agentId: string;
  source?: "projects";
  sourceFocusId?: string | null;
}

export interface BottomNewWorkspaceEntry {
  serverId: string;
  project: HostProjectListItem;
  source: "projects";
  sourceFocusId: string | null;
}

export interface BottomNewWorkspace extends BottomNewWorkspaceEntry {
  setup: NewWorkspaceSetup;
  draftId: string;
  worktreeSlug: string;
  pending: boolean;
  error: string | null;
}

export interface ConsoleTabState {
  activeTab: ConsoleTabId;
  visitedTabs: ReadonlySet<ConsoleTabId>;
  newWorkspace: BottomNewWorkspace | null;
  returnFocusId: string | null;
  openBottomNewWorkspace: (entry: BottomNewWorkspaceEntry) => void;
  setNewWorkspaceServerId: (serverId: string) => void;
  setNewWorkspaceSubmission: (pending: boolean, error: string | null) => void;
  closeBottomNewWorkspace: () => void;
  clearReturnFocus: () => void;
  moreSubpage: ConsoleMoreSubpage | null;
  /**
   * The conversation page that replaces the active tab's content. The tab itself never changes:
   * going back, or picking another tab, leaves the same tab as before (P2-UX §3c).
   */
  conversation: ConsoleConversation | null;
  /**
   * The workspace picker the "+" opens when the upper screen shows no workspace (P2-UX D5). Like
   * the conversation page it replaces the active tab's content and leaves the tab itself alone.
   */
  newAgentPicker: boolean;
  /**
   * The lower screen's "open URL" page (P2-15). The address it takes opens a browser tab on the
   * upper screen, so like the picker it is a page over the active tab, not a tab of its own.
   */
  urlPrompt: boolean;
  setActiveTab: (tab: ConsoleTabIdInput) => void;
  /** Switches to "more" and remembers the subpage so P2-26 can open it directly. */
  openMoreSubpage: (subpage: ConsoleMoreSubpage) => void;
  setMoreSubpage: (subpage: ConsoleMoreSubpage | null) => void;
  openConversation: (conversation: ConsoleConversation) => void;
  closeConversation: () => void;
  openNewAgentPicker: () => void;
  closeNewAgentPicker: () => void;
  openUrlPrompt: () => void;
  closeUrlPrompt: () => void;
  resetVisitedTabs: () => void;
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
  visitedTabs: new Set([DEFAULT_TAB]),
  newWorkspace: null,
  returnFocusId: null,
  openBottomNewWorkspace: (entry) => {
    const projectId = getHostProjectId(entry.project, entry.serverId);
    const setup = createNewWorkspaceSetup(
      {
        serverId: entry.serverId,
        locked: false,
        project: projectId ? { id: projectId, name: entry.project.projectName } : null,
        canCreateWorktree: false,
        supportsMetadata: false,
      },
      { persistIsolation: () => {}, syncBaseAttachment: () => {} },
    );
    set({
      newWorkspace: {
        ...entry,
        setup,
        draftId: generateDraftId(),
        worktreeSlug: createNameId(),
        pending: false,
        error: null,
      },
      conversation: null,
      newAgentPicker: false,
      urlPrompt: false,
      returnFocusId: null,
    });
  },
  setNewWorkspaceServerId: (serverId) =>
    set((state) =>
      state.newWorkspace ? { newWorkspace: { ...state.newWorkspace, serverId } } : {},
    ),
  setNewWorkspaceSubmission: (pending, error) =>
    set((state) =>
      state.newWorkspace ? { newWorkspace: { ...state.newWorkspace, pending, error } } : {},
    ),
  closeBottomNewWorkspace: () =>
    set((state) => ({
      newWorkspace: null,
      returnFocusId: state.newWorkspace?.sourceFocusId ?? null,
    })),
  clearReturnFocus: () => set({ returnFocusId: null }),
  moreSubpage: null,
  conversation: null,
  newAgentPicker: false,
  urlPrompt: false,
  // A tab is always entered from the tab bar, which means its own surface: the subpage, the
  // conversation, the picker and the URL page are cleared here, and `openMoreSubpage`/
  // `openConversation`/`openNewAgentPicker`/`openUrlPrompt` are the only ways in.
  setActiveTab: (tab) =>
    set((state) => {
      const activeTab = migrateConsoleTabId(tab);
      const visitedTabs = new Set(state.visitedTabs);
      visitedTabs.add(activeTab);
      return {
        activeTab,
        visitedTabs,
        newWorkspace: null,
        returnFocusId: null,
        moreSubpage: null,
        conversation: null,
        newAgentPicker: false,
        urlPrompt: false,
      };
    }),
  openMoreSubpage: (subpage) =>
    set((state) => ({
      activeTab: "more",
      visitedTabs: new Set(state.visitedTabs).add("more"),
      newWorkspace: null,
      returnFocusId: null,
      moreSubpage: subpage,
      conversation: null,
      newAgentPicker: false,
      urlPrompt: false,
    })),
  setMoreSubpage: (subpage) => set({ moreSubpage: subpage }),
  openConversation: (conversation) =>
    set({
      conversation,
      newAgentPicker: false,
      urlPrompt: false,
      newWorkspace: null,
      returnFocusId: null,
    }),
  closeConversation: () =>
    set((state) => ({
      conversation: null,
      returnFocusId: state.conversation?.sourceFocusId ?? null,
    })),
  openNewAgentPicker: () =>
    set({
      newAgentPicker: true,
      conversation: null,
      urlPrompt: false,
      newWorkspace: null,
      returnFocusId: null,
    }),
  closeNewAgentPicker: () => set({ newAgentPicker: false }),
  openUrlPrompt: () =>
    set({
      urlPrompt: true,
      conversation: null,
      newAgentPicker: false,
      newWorkspace: null,
      returnFocusId: null,
    }),
  closeUrlPrompt: () => set({ urlPrompt: false }),
  resetVisitedTabs: () => set((state) => ({ visitedTabs: new Set([state.activeTab]) })),
  reset: () =>
    set({
      activeTab: DEFAULT_TAB,
      visitedTabs: new Set([DEFAULT_TAB]),
      newWorkspace: null,
      returnFocusId: null,
      moreSubpage: null,
      conversation: null,
      newAgentPicker: false,
      urlPrompt: false,
    }),
}));

export function openBottomNewWorkspace(entry: BottomNewWorkspaceEntry): void {
  useConsoleTabStore.getState().openBottomNewWorkspace(entry);
}

export function closeBottomNewWorkspace(): void {
  useConsoleTabStore.getState().closeBottomNewWorkspace();
}
