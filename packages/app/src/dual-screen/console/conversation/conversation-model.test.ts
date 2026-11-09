import { describe, expect, it } from "vitest";
import type { StreamItem } from "@/types/stream";
import {
  BOTTOM_CONVERSATION_RECENT_ITEMS,
  buildConversationTabId,
  selectConversationAgent,
  selectConversationTurnPresentation,
  sliceRecentConversationItems,
  toConversationStreamAgent,
} from "./conversation-model";
import {
  createAgentFixture,
  createSessionFixture,
  streamMessages,
} from "./conversation-test-fixtures";

const messages = (count: number): StreamItem[] => streamMessages(count);

const CONVERSATION = { serverId: "srv-1", workspaceId: "ws-1", agentId: "ag-1" };

describe("sliceRecentConversationItems", () => {
  it("keeps a short conversation whole", () => {
    const items = messages(3);
    expect(sliceRecentConversationItems(items).map((item) => item.id)).toEqual(
      items.map((i) => i.id),
    );
  });

  it("hands over only the newest items of a long conversation", () => {
    const items = messages(BOTTOM_CONVERSATION_RECENT_ITEMS + 5);
    const recent = sliceRecentConversationItems(items);
    expect(recent).toHaveLength(BOTTOM_CONVERSATION_RECENT_ITEMS);
    expect(recent[0]!.id).toBe("m-5");
    expect(recent[recent.length - 1]!.id).toBe(`m-${items.length - 1}`);
  });

  it("does not mutate the store's tail", () => {
    const items = messages(2);
    const recent = sliceRecentConversationItems(items);
    recent.push(...messages(1));
    expect(items).toHaveLength(2);
  });
});

describe("conversation selectors", () => {
  it("finds the agent and describes it the way the timeline wants", () => {
    const session = createSessionFixture();
    const agent = selectConversationAgent(session, CONVERSATION);
    expect(agent?.id).toBe("ag-1");
    expect(toConversationStreamAgent(agent!, "srv-1")).toMatchObject({
      serverId: "srv-1",
      id: "ag-1",
      workspaceId: "ws-1",
      cwd: "/workspace",
      lastError: null,
      projectPlacement: null,
    });
  });

  it("is empty for an agent the session never loaded", () => {
    expect(
      selectConversationAgent(createSessionFixture(), { ...CONVERSATION, agentId: "gone" }),
    ).toBeNull();
    expect(selectConversationAgent(undefined, CONVERSATION)).toBeNull();
  });

  it("derives turn liveness from the same selector the upper panel uses", () => {
    const session = createSessionFixture({
      agents: [createAgentFixture({ turn: { phase: "open" } as never })],
    });
    expect(selectConversationTurnPresentation(session, CONVERSATION).isActive).toBe(true);
    expect(selectConversationTurnPresentation(createSessionFixture(), CONVERSATION).isActive).toBe(
      false,
    );
  });

  it("keys composer state per agent without colliding with a real tab", () => {
    expect(buildConversationTabId(CONVERSATION)).toBe("bottom-conversation:srv-1:ag-1");
  });
});
