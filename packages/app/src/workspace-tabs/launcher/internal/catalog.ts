export const PRIMARY_LAUNCH_ORDER = [
  "agent",
  "terminal",
  "changes",
  "diff",
  "files",
  "browser",
  "pullRequest",
] as const;

export const SUPPORTING_LAUNCH_ORDER = [
  "changes",
  "terminal",
  "diff",
  "files",
  "agent",
  "browser",
  "pullRequest",
] as const;

export type BuiltInLaunchItemId = (typeof PRIMARY_LAUNCH_ORDER)[number];

export function getBuiltInLaunchOrder(purpose: "primary" | "supporting") {
  return purpose === "supporting" ? SUPPORTING_LAUNCH_ORDER : PRIMARY_LAUNCH_ORDER;
}

/**
 * THOR(browser): a launch row that opens no tab of its own sits right after the row it belongs to
 * (card P2-15 — "open URL" next to "new browser tab"), and falls to the end when that row is not in
 * this menu. `null` leaves the menu exactly as the caller built it.
 */
export function insertLaunchItemAfter<T extends { id: string }>(
  items: readonly T[],
  extra: T | null,
  anchorId: string,
): readonly T[] {
  if (!extra) {
    return items;
  }
  const anchorIndex = items.findIndex((item) => item.id === anchorId);
  if (anchorIndex < 0) {
    return [...items, extra];
  }
  return [...items.slice(0, anchorIndex + 1), extra, ...items.slice(anchorIndex + 1)];
}
