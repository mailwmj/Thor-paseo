import { useSessionStore } from "@/stores/session-store";
/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { within } from "@testing-library/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DaemonClient } from "@getpaseo/client/internal/daemon-client";
import type { PendingPermission } from "@/types/shared";
import type { PermissionRequestController } from "@/agent-stream/permission-request-controller";
import { PermissionRequestCard } from "@/agent-stream/permission-request-card";
import {
  QuestionFormCard,
  clearQuestionFormDraft,
  getQuestionFormDraft,
} from "@/components/question-form-card";
import {
  APPROVAL_CARD_MAX_HEIGHT_RATIO,
  ApprovalTakeoverCard,
  QUESTION_CARD_CHROME_HEIGHT,
  resolveApprovalCardMaxHeight,
  resolveQuestionBodyMaxHeight,
} from "./approval-takeover-card";
import type { ApprovalQueueItem } from "./approval-takeover-model";

vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) =>
      ({
        "agentStream.permission.required": "Permission Required",
        "agentStream.permission.question": "How do you want to proceed?",
        "agentStream.permission.deny": "Deny",
        "agentStream.permission.accept": "Accept",
        "agentStream.permission.implement": "Implement",
        "agentStream.permission.plan": "Plan",
        "agentStream.permission.proposedPlan": "Proposed plan",
        "message.question.responseFailed": "Could not send your response. Try again.",
        "message.question.submit": "Submit",
        "message.question.dismiss": "Dismiss",
      })[key] ??
      fallback ??
      key,
  }),
}));

vi.mock("@/components/markdown/renderer", () => ({
  MarkdownRenderer: ({ text }: { text: string }) => <span>{text}</span>,
}));

const TOOL_PERMISSION: PendingPermission = {
  key: "perm-tool-1",
  agentId: "agent-1",
  request: {
    id: "req-1",
    provider: "claude",
    kind: "tool",
    name: "bash",
    title: "Run command",
    description: "Run adb shell",
    actions: [
      { id: "deny", label: "Deny", behavior: "deny" },
      { id: "allow", label: "Allow", behavior: "allow" },
    ],
  },
};

const QUESTION_PERMISSION: PendingPermission = {
  key: "perm-question-1",
  agentId: "agent-1",
  request: {
    id: "req-q1",
    provider: "claude",
    name: "AskUserQuestion",
    kind: "question",
    input: {
      questions: [
        {
          question: "Which component?",
          header: "Component",
          options: [{ label: "Console" }, { label: "Explorer" }, { label: "Composer" }],
          multiSelect: false,
          allowOther: true,
        },
      ],
    },
  },
};

function createController(
  overrides: Partial<PermissionRequestController> = {},
): PermissionRequestController {
  return {
    isResponding: false,
    isError: false,
    errorMessage: null,
    responseError: null,
    respondingActionId: null,
    respond: vi.fn(),
    respondToAction: vi.fn(),
    ...overrides,
  };
}

function createNeverResolvingClient(): DaemonClient {
  return {
    respondToPermissionAndWait: vi.fn(() => new Promise(() => {})),
  } as unknown as DaemonClient;
}

function createItem(permission: PendingPermission): ApprovalQueueItem {
  return {
    key: permission.key,
    serverId: "srv-1",
    agentId: permission.agentId,
    workspaceId: "ws-1",
    permission,
    projectName: "ThorProject",
    agentName: "Fixer",
    title: "ThorProject · Fixer",
  };
}

describe("approval takeover cards", () => {
  let container: HTMLDivElement;
  let root: Root;
  let queryClient: QueryClient;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    queryClient.clear();
    useSessionStore.setState({ sessions: {} });
  });

  function render(node: React.ReactNode, withQuery = false) {
    act(() =>
      root.render(
        withQuery ? <QueryClientProvider client={queryClient}>{node}</QueryClientProvider> : node,
      ),
    );
  }

  it("shows the upper card read-only, with no submittable action", () => {
    render(<PermissionRequestCard permission={TOOL_PERMISSION} readOnly />);

    expect(container.querySelector('[data-testid="permission-request-readonly"]')).toBeNull();
    expect(container.textContent).not.toContain("Permission Required");
    expect(container.querySelector('[data-testid="permission-request-deny"]')).toBeNull();
    expect(container.querySelector('[data-testid="permission-request-action-allow"]')).toBeNull();
  });

  it("keeps exactly one submittable card when both screens render the same request", () => {
    const controller = createController();
    render(
      <>
        <div data-testid="upper-screen">
          <PermissionRequestCard permission={TOOL_PERMISSION} readOnly />
        </div>
        <div data-testid="lower-screen">
          <ApprovalTakeoverCard
            item={createItem(TOOL_PERMISSION)}
            controller={controller}
            position={1}
            total={2}
          />
        </div>
      </>,
    );

    expect(
      container.querySelectorAll('[data-testid="permission-request-action-allow"]'),
    ).toHaveLength(1);
    expect(container.querySelector('[data-testid="approval-takeover-header"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="approval-takeover-title"]')?.textContent).toBe(
      "ThorProject · Fixer",
    );
    expect(
      container.querySelector('[data-testid="approval-takeover-queue-badge"]')?.textContent,
    ).toBe("1/2");
  });

  it("shows every provider action in the takeover layout", () => {
    const permission: PendingPermission = {
      ...TOOL_PERMISSION,
      request: {
        ...TOOL_PERMISSION.request,
        actions: [
          { id: "deny", label: "Deny", behavior: "deny" },
          { id: "once", label: "Allow once", behavior: "allow" },
          { id: "always", label: "Always allow", behavior: "allow" },
        ],
      },
    };
    render(
      <ApprovalTakeoverCard
        item={createItem(permission)}
        controller={createController()}
        position={1}
        total={1}
      />,
    );
    expect(within(container).getByRole("button", { name: "Allow once" })).toBeTruthy();
    expect(within(container).getByRole("button", { name: "Always allow" })).toBeTruthy();
    expect(within(container).getByRole("button", { name: "Deny" })).toBeTruthy();
  });

  it("lays out provider actions in the takeover's two-column rows", () => {
    render(
      <ApprovalTakeoverCard
        item={createItem(TOOL_PERMISSION)}
        controller={createController()}
        position={1}
        total={1}
      />,
    );
    const allow = container.querySelector(
      '[data-testid="permission-request-action-allow"]',
    ) as HTMLElement;
    const actionRow = allow.parentElement as HTMLElement;
    expect(allow.style.flexBasis).toBe("40%");
    expect(allow.style.flexGrow).toBe("1");
    expect(actionRow.style.flexDirection).toBe("row");
    expect(actionRow.style.gap).toBe("8px");
  });

  it("lays out the question form's actions in the takeover's two-column rows", () => {
    render(
      <ApprovalTakeoverCard
        item={createItem(QUESTION_PERMISSION)}
        controller={createController()}
        position={1}
        total={1}
      />,
    );
    const submit = container.querySelector(
      '[data-testid="question-form-primary-action"]',
    ) as HTMLElement;
    const actionRow = submit.parentElement as HTMLElement;
    expect(submit.style.flexBasis).toBe("40%");
    expect(submit.style.flexGrow).toBe("1");
    expect(actionRow.style.flexDirection).toBe("row");
    expect(actionRow.style.gap).toBe("8px");
  });

  it("sits after the message list instead of covering the screen", () => {
    // P2-28 moved the card out of the takeover overlay and into the request's conversation page,
    // under its transcript, so it must stay in flow and be content-sized: C9's zero-height body
    // came from flexing children inside a card whose height nothing had defined.
    render(
      <ApprovalTakeoverCard
        item={createItem(QUESTION_PERMISSION)}
        controller={createController()}
        position={1}
        total={1}
        pageHeight={400}
      />,
    );
    const takeover = container.querySelector('[data-testid="approval-takeover"]') as HTMLElement;
    expect(takeover.style.position).not.toBe("absolute");
    expect(takeover.style.flexShrink).toBe("0");
    expect(takeover.style.borderTopWidth).toBe("1px");
    // Nothing in the chain claims a share of a height the parent does not define.
    const questionCard = container.querySelector(
      '[data-testid="question-form-card"]',
    ) as HTMLElement;
    expect(questionCard.style.flexGrow).not.toBe("1");
    expect(questionCard.style.flexBasis).not.toBe("0%");
  });

  it("bounds a tall question body to the card's share of the page", () => {
    render(
      <ApprovalTakeoverCard
        item={createItem(QUESTION_PERMISSION)}
        controller={createController()}
        position={1}
        total={1}
        pageHeight={400}
      />,
    );

    const bodyMaxHeight = resolveQuestionBodyMaxHeight(400);
    expect(bodyMaxHeight).toBe(
      Math.round(400 * APPROVAL_CARD_MAX_HEIGHT_RATIO) - QUESTION_CARD_CHROME_HEIGHT,
    );
    // The message list keeps the rest of the page, so the body can never use all of it.
    expect(bodyMaxHeight).toBeLessThan(400 * APPROVAL_CARD_MAX_HEIGHT_RATIO);
    expect(bodyMaxHeight).toBeGreaterThan(0);
    const questionScroll = container.querySelector(
      '[data-testid="question-form-scroll"]',
    ) as HTMLElement;
    expect(questionScroll.style.maxHeight).toBe(`${bodyMaxHeight}px`);
    // A body that scrolls, with the pinned actions outside it: they stay reachable.
    expect(questionScroll.style.flexBasis).not.toBe("0%");
    expect(questionScroll.querySelector('[data-testid="question-form-primary-action"]')).toBeNull();
    expect(container.querySelector('[data-testid="question-form-primary-action"]')).not.toBeNull();
  });

  it("never gives the question body a negative height on a page shorter than the card's chrome", () => {
    expect(resolveQuestionBodyMaxHeight(120)).toBe(0);
    render(
      <ApprovalTakeoverCard
        item={createItem(QUESTION_PERMISSION)}
        controller={createController()}
        position={1}
        total={1}
        pageHeight={120}
      />,
    );
    const questionScroll = container.querySelector(
      '[data-testid="question-form-scroll"]',
    ) as HTMLElement;
    expect(questionScroll.style.maxHeight).toBe("0px");
    expect(container.querySelector('[data-testid="question-form-primary-action"]')).not.toBeNull();
  });

  it("bounds a tool request's card the same way, and leaves it unbounded before the page is measured", () => {
    render(
      <ApprovalTakeoverCard
        item={createItem(TOOL_PERMISSION)}
        controller={createController()}
        position={1}
        total={1}
        pageHeight={400}
      />,
    );
    const scroller = container.querySelector(
      '[data-testid="approval-takeover-scroll"]',
    ) as HTMLElement;
    expect(scroller.style.maxHeight).toBe(`${resolveApprovalCardMaxHeight(400)}px`);
    expect(resolveApprovalCardMaxHeight(undefined)).toBeUndefined();
    expect(resolveQuestionBodyMaxHeight(undefined)).toBeUndefined();
  });

  it("pins question actions below a scrollable question body", () => {
    render(
      <ApprovalTakeoverCard
        item={createItem(QUESTION_PERMISSION)}
        controller={createController()}
        position={1}
        total={1}
      />,
    );

    const takeover = container.querySelector('[data-testid="approval-takeover"]');
    const questionScroll = container.querySelector('[data-testid="question-form-scroll"]');
    const submit = container.querySelector('[data-testid="question-form-primary-action"]');
    expect(takeover?.querySelector('[data-testid="approval-takeover-pinned"]')).not.toBeNull();
    expect(questionScroll).not.toBeNull();
    expect(
      questionScroll?.querySelector('[data-testid="question-form-primary-action"]'),
    ).toBeNull();
    expect(submit).not.toBeNull();
  });

  it("passes both provider actions to the single controller", () => {
    const controller = createController();
    render(
      <ApprovalTakeoverCard
        item={createItem(TOOL_PERMISSION)}
        controller={controller}
        position={1}
        total={1}
      />,
    );

    act(() => within(container).getByRole("button", { name: "Allow" }).click());
    act(() => within(container).getByRole("button", { name: "Deny" }).click());
    expect(controller.respondToAction).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ id: "allow", behavior: "allow" }),
    );
    expect(controller.respondToAction).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ id: "deny", behavior: "deny" }),
    );
  });

  it("lets the takeover question select, type other, and submit", () => {
    const controller = createController();
    render(
      <ApprovalTakeoverCard
        item={createItem(QUESTION_PERMISSION)}
        controller={controller}
        position={1}
        total={1}
      />,
    );

    const view = within(container);
    act(() => view.getByRole("radio", { name: "Explorer" }).click());
    expect(view.getByRole("radio", { name: "Explorer" }).getAttribute("aria-checked")).toBe("true");
    const input = view.getByRole<HTMLInputElement>("textbox", { name: "Which component?" });
    const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    if (!valueSetter) throw new Error("HTML input value setter is unavailable");
    act(() => {
      valueSetter.call(input, "Custom");
      input.dispatchEvent(new InputEvent("input", { bubbles: true, data: "Custom" }));
    });
    act(() => view.getByRole("button", { name: "Submit" }).click());
    expect(controller.respond).toHaveBeenCalledWith({
      behavior: "allow",
      updatedInput: expect.objectContaining({ answers: { Component: "Custom" } }),
    });
  });

  it("keeps single-screen behavior: the card owns its actions and submits them", async () => {
    const client = createNeverResolvingClient();
    useSessionStore.setState({
      sessions: {
        "": { pendingPermissions: new Map([[TOOL_PERMISSION.key, TOOL_PERMISSION]]) } as never,
      },
    });
    render(<PermissionRequestCard permission={TOOL_PERMISSION} client={client} />, true);

    const allow = container.querySelector(
      '[data-testid="permission-request-action-allow"]',
    ) as HTMLElement;
    expect(allow).not.toBeNull();
    expect(container.querySelector('[data-testid="permission-request-readonly"]')).toBeNull();

    act(() => allow.click());
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(client.respondToPermissionAndWait).toHaveBeenCalledTimes(1);
  });

  it("preserves question answers when the takeover container switches requests", () => {
    clearQuestionFormDraft(JSON.stringify(["", QUESTION_PERMISSION.key]));
    render(
      <QuestionFormCard
        permission={QUESTION_PERMISSION}
        onRespond={vi.fn()}
        isResponding={false}
        responseError={null}
      />,
    );

    const view = within(container);
    act(() => view.getByRole("radio", { name: "Explorer" }).click());
    expect(
      getQuestionFormDraft(JSON.stringify(["", QUESTION_PERMISSION.key]))?.selections[0]?.has(1),
    ).toBe(true);

    act(() => root.render(<div>another tab</div>));
    render(
      <QuestionFormCard
        permission={QUESTION_PERMISSION}
        onRespond={vi.fn()}
        isResponding={false}
        responseError={null}
      />,
    );

    const restored = within(container).getByRole("radio", { name: "Explorer" });
    expect(restored.getAttribute("aria-checked")).toBe("true");
    clearQuestionFormDraft(JSON.stringify(["", QUESTION_PERMISSION.key]));
  });

  it("does not change question answers from the read-only upper card", () => {
    clearQuestionFormDraft(JSON.stringify(["", QUESTION_PERMISSION.key]));
    render(
      <QuestionFormCard
        permission={QUESTION_PERMISSION}
        onRespond={vi.fn()}
        isResponding={false}
        responseError={null}
        readOnly
      />,
    );

    const view = within(container);
    act(() => view.getByRole("radio", { name: "Console" }).click());
    expect(getQuestionFormDraft(JSON.stringify(["", QUESTION_PERMISSION.key]))?.selections).toEqual(
      {},
    );
    expect(container.textContent).not.toContain("Permission Required");
    expect(container.querySelector('[data-testid="question-form-primary-action"]')).toBeNull();
    clearQuestionFormDraft(JSON.stringify(["", QUESTION_PERMISSION.key]));
  });
  it("shares a question draft across two mounted screens and transfers editing", () => {
    const key = JSON.stringify(["", QUESTION_PERMISSION.key]);
    clearQuestionFormDraft(key);
    const card = (readOnly: boolean) => (
      <QuestionFormCard
        permission={QUESTION_PERMISSION}
        onRespond={vi.fn()}
        isResponding={false}
        responseError={null}
        readOnly={readOnly}
      />
    );
    const screens = (bottomEditable: boolean) => (
      <>
        <div data-testid="top">{card(bottomEditable)}</div>
        <div data-testid="bottom">{card(!bottomEditable)}</div>
      </>
    );
    render(screens(true));
    act(() =>
      within(container.querySelector('[data-testid="bottom"]') as HTMLElement)
        .getByRole("radio", { name: "Explorer" })
        .click(),
    );
    expect(
      within(container.querySelector('[data-testid="top"]') as HTMLElement)
        .getByRole("radio", { name: "Explorer" })
        .getAttribute("aria-checked"),
    ).toBe("true");
    render(screens(false));
    act(() =>
      within(container.querySelector('[data-testid="top"]') as HTMLElement)
        .getByRole("radio", { name: "Composer" })
        .click(),
    );
    act(() => root.render(<div />));
    render(screens(true));
    expect(
      within(container.querySelector('[data-testid="bottom"]') as HTMLElement)
        .getByRole("radio", { name: "Composer" })
        .getAttribute("aria-checked"),
    ).toBe("true");
    clearQuestionFormDraft(key);
  });
  it("keeps drafts separate for the same request key on different hosts", () => {
    const first = JSON.stringify(["host-a", QUESTION_PERMISSION.key]);
    const second = JSON.stringify(["host-b", QUESTION_PERMISSION.key]);
    clearQuestionFormDraft(first);
    clearQuestionFormDraft(second);
    render(
      <>
        <div data-testid="a">
          <QuestionFormCard
            serverId="host-a"
            permission={QUESTION_PERMISSION}
            onRespond={vi.fn()}
            isResponding={false}
            responseError={null}
          />
        </div>
        <div data-testid="b">
          <QuestionFormCard
            serverId="host-b"
            permission={QUESTION_PERMISSION}
            onRespond={vi.fn()}
            isResponding={false}
            responseError={null}
          />
        </div>
      </>,
    );
    act(() =>
      within(container.querySelector('[data-testid="a"]') as HTMLElement)
        .getByRole("radio", { name: "Explorer" })
        .click(),
    );
    act(() =>
      within(container.querySelector('[data-testid="b"]') as HTMLElement)
        .getByRole("radio", { name: "Composer" })
        .click(),
    );
    expect(getQuestionFormDraft(first).selections[0]?.has(1)).toBe(true);
    expect(getQuestionFormDraft(second).selections[0]?.has(2)).toBe(true);
    clearQuestionFormDraft(first);
    clearQuestionFormDraft(second);
  });
});
