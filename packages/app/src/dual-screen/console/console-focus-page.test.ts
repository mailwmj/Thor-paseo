import { describe, expect, it } from "vitest";

import { consoleFocusPageKey, type ConsoleFocusPage } from "./console-focus-page";

function page(overrides: Partial<ConsoleFocusPage> = {}): ConsoleFocusPage {
  return {
    activeTab: "input",
    moreSubpage: null,
    conversation: null,
    newAgentPicker: false,
    ...overrides,
  };
}

describe("the page the lower screen's cursor remembers", () => {
  it("changes with the tab", () => {
    expect(consoleFocusPageKey(page({ activeTab: "status" }))).not.toBe(
      consoleFocusPageKey(page()),
    );
  });

  it("changes with a more subpage", () => {
    expect(consoleFocusPageKey(page({ activeTab: "more", moreSubpage: "git" }))).not.toBe(
      consoleFocusPageKey(page({ activeTab: "more" })),
    );
  });

  it("changes with the conversation's agent", () => {
    const first = { serverId: "s1", workspaceId: "w1", agentId: "a1" };
    expect(
      consoleFocusPageKey(page({ conversation: first })) ===
        consoleFocusPageKey(page({ conversation: { ...first } })),
    ).toBe(true);
    expect(consoleFocusPageKey(page({ conversation: { ...first, agentId: "a2" } }))).not.toBe(
      consoleFocusPageKey(page({ conversation: first })),
    );
  });

  it("changes when the workspace picker takes the page", () => {
    expect(consoleFocusPageKey(page({ newAgentPicker: true }))).not.toBe(
      consoleFocusPageKey(page()),
    );
  });
});
