/**
 * THOR(gamepad-keys): the upper tabs the user has actually looked at, so Select behaves like
 * Alt+Tab instead of "some other tab" (P2-UX §4).
 *
 * The stack holds the tabs in the order they were visited, oldest first, and never the tab that is
 * on screen. Both operations are pure arrays of entries, so ordering — including coming back to a
 * tab you already left once — is testable without the layout store.
 */

export interface TopTabEntry {
  serverId: string;
  workspaceId: string;
  tabId: string;
}

/** How many tabs Select can walk back through. */
const DEFAULT_LIMIT = 10;

export function topTabEntriesEqual(a: TopTabEntry | null, b: TopTabEntry | null): boolean {
  if (!a || !b) return a === b;
  return a.serverId === b.serverId && a.workspaceId === b.workspaceId && a.tabId === b.tabId;
}

/**
 * Records `entry` as the tab on screen. The tab being left joins the stack; an older visit of the
 * new tab is dropped, so the stack never offers the tab already showing or a duplicate of it.
 */
export function pushTopTabEntry(
  stack: readonly TopTabEntry[],
  current: TopTabEntry | null,
  entry: TopTabEntry,
  limit: number = DEFAULT_LIMIT,
): TopTabEntry[] {
  if (!current) return stack.slice();
  if (topTabEntriesEqual(current, entry)) return stack.slice();
  const next = stack.filter(
    (item) => !topTabEntriesEqual(item, entry) && !topTabEntriesEqual(item, current),
  );
  next.push(current);
  return next.slice(Math.max(0, next.length - limit));
}

/**
 * The tabs Select may return to, most recent first, never the one on screen. The caller picks the
 * first entry whose tab still exists; a closed tab is the layout store's answer, not this stack's.
 */
export function previousTopTabEntries(
  stack: readonly TopTabEntry[],
  current: TopTabEntry | null,
): TopTabEntry[] {
  const result: TopTabEntry[] = [];
  for (let index = stack.length - 1; index >= 0; index -= 1) {
    const entry = stack[index];
    if (!entry || topTabEntriesEqual(entry, current)) continue;
    result.push(entry);
  }
  return result;
}

/** The newest candidate the upper screen can still show, or `null` when every tab was closed. */
export function firstLiveTopTabEntry(
  candidates: readonly TopTabEntry[],
  isLive: (entry: TopTabEntry) => boolean,
): TopTabEntry | null {
  return candidates.find((entry) => isLive(entry)) ?? null;
}

export function createTopTabHistory(limit: number = DEFAULT_LIMIT) {
  let stack: TopTabEntry[] = [];
  let current: TopTabEntry | null = null;
  return {
    getCurrent(): TopTabEntry | null {
      return current;
    },
    /** Called whenever the upper screen's focused tab changes, including on a no-op re-render. */
    visit(entry: TopTabEntry | null): void {
      if (!entry) return;
      if (topTabEntriesEqual(entry, current)) return;
      stack = pushTopTabEntry(stack, current, entry, limit);
      current = entry;
    },
    previousCandidates(): TopTabEntry[] {
      return previousTopTabEntries(stack, current);
    },
    reset(): void {
      stack = [];
      current = null;
    },
  };
}

export const topTabHistory = createTopTabHistory();
