/**
 * Placeholder text for the lower screen's composer (UX-v2 card T-03).
 *
 * `Reply to {{agent}}` interpolates the whole agent title, and agent titles are often a full
 * sentence. On the lower screen that wrapped to a second line, which the composer's fixed-height
 * text row then painted over the toolbar. Cutting the title keeps the placeholder on one line at
 * every title length, and the title stays readable in the reminder row and the page header.
 */
export const REPLY_PLACEHOLDER_TITLE_LIMIT = 24;

/**
 * Cuts a title to `REPLY_PLACEHOLDER_TITLE_LIMIT` characters, adding an ellipsis only when
 * something was dropped.
 *
 * Counted in code points so a CJK or emoji title is cut by visible character, not by UTF-16 unit
 * (which would split a surrogate pair).
 */
export function truncateReplyTitle(title: string): string {
  const characters = Array.from(title);
  if (characters.length <= REPLY_PLACEHOLDER_TITLE_LIMIT) return title;
  return `${characters.slice(0, REPLY_PLACEHOLDER_TITLE_LIMIT).join("")}…`;
}
