import { useEffect } from "react";

import { thorFocus } from "../focus/focus-store";
import {
  useConsoleTabStore,
  type ConsoleConversation,
  type ConsoleMoreSubpage,
  type ConsoleTabId,
} from "./console-tab-store";

/**
 * THOR(ux-v2) R1-01: what the cursor's remembered position belongs to.
 *
 * The tab on screen plus whatever replaces its content — a "more" subpage, a conversation, or the
 * workspace picker. Anything else about the lower screen (a sheet, a card, a scroll position) does
 * not make the page a different one: the cross must survive those.
 */
export interface ConsoleFocusPage {
  activeTab: ConsoleTabId;
  moreSubpage: ConsoleMoreSubpage | null;
  conversation: ConsoleConversation | null;
  newAgentPicker: boolean;
  newWorkspace?: boolean;
}

export function consoleFocusPageKey(page: ConsoleFocusPage): string {
  const variant = pageVariant(page);
  return `${page.activeTab}|${variant}`;
}

/** The one thing that replaces the tab's own content, if any. */
function pageVariant(page: ConsoleFocusPage): string {
  const { conversation, moreSubpage, newAgentPicker, newWorkspace } = page;
  if (newWorkspace) return "new-workspace";
  if (conversation) {
    return `conversation:${conversation.serverId}:${conversation.workspaceId}:${conversation.agentId}`;
  }
  if (moreSubpage) return `subpage:${moreSubpage}`;
  if (newAgentPicker) return "new-agent-picker";
  return "tab";
}

/**
 * Tells the cursor store which page the lower screen is showing, so a page switch drops the old
 * page's remembered position instead of jumping back to it (card R1-01). Call once, in the shell.
 */
export function useConsoleFocusPage(): void {
  const activeTab = useConsoleTabStore((state) => state.activeTab);
  const moreSubpage = useConsoleTabStore((state) => state.moreSubpage);
  const conversation = useConsoleTabStore((state) => state.conversation);
  const newAgentPicker = useConsoleTabStore((state) => state.newAgentPicker);
  const newWorkspace = useConsoleTabStore((state) => state.newWorkspace);
  const pageKey = consoleFocusPageKey({
    activeTab,
    moreSubpage,
    conversation,
    newAgentPicker,
    newWorkspace: newWorkspace !== null,
  });

  useEffect(() => {
    thorFocus.setPage(pageKey);
  }, [pageKey]);
}
