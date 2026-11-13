import { describe, expect, it } from "vitest";

import { REPLY_PLACEHOLDER_TITLE_LIMIT, truncateReplyTitle } from "./reply-placeholder";

describe("truncateReplyTitle", () => {
  it("keeps a short title untouched, with no ellipsis", () => {
    expect(truncateReplyTitle("Harbor web")).toBe("Harbor web");
    expect(truncateReplyTitle("x".repeat(REPLY_PLACEHOLDER_TITLE_LIMIT))).toBe(
      "x".repeat(REPLY_PLACEHOLDER_TITLE_LIMIT),
    );
  });

  it("cuts a long title to the limit and marks the cut", () => {
    const long = "Before you change anything, ask me which rounding rule to use";
    const cut = truncateReplyTitle(long);
    expect(cut).toBe(`${long.slice(0, REPLY_PLACEHOLDER_TITLE_LIMIT)}…`);
    expect(Array.from(cut)).toHaveLength(REPLY_PLACEHOLDER_TITLE_LIMIT + 1);
  });

  it("counts CJK characters one at a time, not UTF-16 units", () => {
    // 24 characters, each one code unit here, so nothing is cut.
    const cjk = "翻".repeat(REPLY_PLACEHOLDER_TITLE_LIMIT);
    expect(truncateReplyTitle(cjk)).toBe(cjk);
    expect(truncateReplyTitle(`${cjk}多`)).toBe(`${cjk}…`);
  });

  it("does not split a surrogate pair", () => {
    const emoji = "🚀";
    const cut = truncateReplyTitle(emoji.repeat(REPLY_PLACEHOLDER_TITLE_LIMIT + 1));
    expect(Array.from(cut)).toHaveLength(REPLY_PLACEHOLDER_TITLE_LIMIT + 1);
    // The last character is the ellipsis, so the cut never lands mid-emoji.
    expect(cut.endsWith("…")).toBe(true);
    expect(cut).not.toContain("\uFFFD");
  });
});
