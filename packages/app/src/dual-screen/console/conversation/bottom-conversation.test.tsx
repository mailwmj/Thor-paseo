/** @vitest-environment jsdom */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const streamView = vi.hoisted(() => ({ props: [] as unknown[] }));

// The upstream timeline is its own suite's subject; this page is about which slice it is given
// and which agent the header addresses.
vi.mock("@/agent-stream/view", async () => {
  const { forwardRef, useImperativeHandle } = await import("react");
  return {
    AgentStreamView: forwardRef(function StreamViewMock(
      props: Record<string, unknown>,
      ref: React.Ref<unknown>,
    ) {
      useImperativeHandle(ref, () => ({
        scrollToBottom: () => {
          streamView.props.push({ scrolled: true });
        },
        prepareForViewportChange: () => {},
      }));
      streamView.props.push(props);
      const items = props.streamItems as { id: string }[];
      return (
        <div data-testid="stream-view" data-agent={String(props.agentId)}>
          {items.map((item) => item.id).join(",")}
        </div>
      );
    }),
  };
});
vi.mock("./use-viewed-conversation", () => ({ useViewedConversationAgent: () => {} }));

const navigateToAgentMock = vi.fn();
vi.mock("@/utils/navigate-to-agent", () => ({
  navigateToAgent: (input: unknown) => navigateToAgentMock(input),
}));

vi.mock("react-i18next", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  const strings: Record<string, string> = {
    "console.conversation.openOnTop": "Open on top",
    "common.actions.back": "Back",
    "agentList.fallbackTitle": "New session",
    "sidebar.statusBucket.working": "运行中",
    "sidebar.statusBucket.done": "已完成",
    "console.reminder.needsAnswer": "等你回答",
    "console.reminder.needsApproval": "等你审批",
    "console.reminder.failed": "失败",
    "console.reminder.readyToReview": "待查看",
  };
  return {
    ...actual,
    useTranslation: () => ({
      t: (key: string, options?: Record<string, string>) => strings[key] ?? options?.agent ?? key,
    }),
  };
});

vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

import { useSessionStore } from "@/stores/session-store";
import { BottomConversationPage } from "./bottom-conversation";
import { BOTTOM_CONVERSATION_RECENT_ITEMS } from "./conversation-model";
import { useConsoleTabStore } from "../console-tab-store";
import {
  createAgentFixture,
  createSessionFixture,
  streamMessages,
} from "./conversation-test-fixtures";

const CONVERSATION = { serverId: "srv-1", workspaceId: "ws-1", agentId: "ag-1" };

function seedSession(messageCount: number) {
  const tail = new Map([["ag-1", streamMessages(messageCount)]]);
  useSessionStore.setState({
    sessions: {
      "srv-1": createSessionFixture({
        agents: [createAgentFixture({ title: "Fixer" })],
        streamTail: tail,
      }),
    },
  });
}

describe("BottomConversationPage", () => {
  let root: Root | null = null;
  let container: HTMLElement | null = null;

  beforeEach(() => {
    streamView.props = [];
    navigateToAgentMock.mockClear();
    useConsoleTabStore.getState().reset();
    useConsoleTabStore.getState().openConversation(CONVERSATION);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root?.unmount());
    root = null;
    container?.remove();
    container = null;
  });

  function render() {
    act(() => {
      root?.render(<BottomConversationPage conversation={CONVERSATION} />);
    });
  }

  it("renders the agent's newest messages and names it in the header", () => {
    seedSession(BOTTOM_CONVERSATION_RECENT_ITEMS + 5);
    render();

    expect(
      container?.querySelector('[data-testid="console-conversation-title"]')?.textContent,
    ).toBe("Fixer");
    const stream = container?.querySelector('[data-testid="stream-view"]');
    expect(stream?.getAttribute("data-agent")).toBe("ag-1");
    const ids = stream?.textContent?.split(",") ?? [];
    expect(ids).toHaveLength(BOTTOM_CONVERSATION_RECENT_ITEMS);
    expect(ids[0]).toBe("m-5");
    expect(ids[ids.length - 1]).toBe("m-24");
  });

  it("opens at the newest message", () => {
    seedSession(3);
    render();
    expect(streamView.props.some((props) => (props as { scrolled?: boolean }).scrolled)).toBe(true);
  });

  it("prints the project and the status word under the title", () => {
    useSessionStore.setState({
      sessions: {
        "srv-1": createSessionFixture({
          agents: [
            createAgentFixture({
              title: "Fixer",
              status: "idle",
              requiresAttention: true,
              attentionReason: "finished",
            }),
          ],
        }),
      },
    });
    render();

    expect(container?.querySelector('[data-testid="console-conversation-meta"]')?.textContent).toBe(
      "ThorProject · 待查看",
    );
  });

  it("tells a question apart from a tool approval under the title", () => {
    useSessionStore.setState({
      sessions: {
        "srv-1": createSessionFixture({
          agents: [
            createAgentFixture({
              title: "Fixer",
              status: "running",
              pendingPermissions: [
                {
                  id: "p1",
                  name: "ask_user_question",
                  kind: "question",
                  title: "Which rounding?",
                  provider: "claude",
                },
              ],
            }),
          ],
        }),
      },
    });
    render();

    expect(container?.querySelector('[data-testid="console-conversation-meta"]')?.textContent).toBe(
      "ThorProject · 等你回答",
    );
  });

  it("goes back to the tab it was entered from", () => {
    useConsoleTabStore.getState().setActiveTab("status");
    useConsoleTabStore.getState().openConversation(CONVERSATION);
    seedSession(3);
    render();

    act(() => {
      container?.querySelector<HTMLElement>('[data-testid="console-conversation-back"]')?.click();
    });

    expect(useConsoleTabStore.getState().conversation).toBeNull();
    expect(useConsoleTabStore.getState().activeTab).toBe("status");
    expect(navigateToAgentMock).not.toHaveBeenCalled();
  });

  it("hands the agent to the upper screen and closes the page", () => {
    useConsoleTabStore.getState().setActiveTab("projects");
    useConsoleTabStore.getState().openConversation(CONVERSATION);
    seedSession(3);
    render();

    act(() => {
      container
        ?.querySelector<HTMLElement>('[data-testid="console-conversation-open-on-top"]')
        ?.click();
    });

    expect(navigateToAgentMock).toHaveBeenCalledWith({
      serverId: "srv-1",
      agentId: "ag-1",
      workspaceId: "ws-1",
    });
    expect(useConsoleTabStore.getState().conversation).toBeNull();
    expect(useConsoleTabStore.getState().activeTab).toBe("projects");
  });
});
