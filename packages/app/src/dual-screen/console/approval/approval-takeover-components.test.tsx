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
import {
  PermissionRequestCard,
  TAKEOVER_PREVIEW_MAX_HEIGHT,
} from "@/agent-stream/permission-request-card";
import {
  QuestionFormCard,
  clearQuestionFormDraft,
  getQuestionFormDraft,
} from "@/components/question-form-card";
import { ApprovalTakeoverCard } from "./approval-takeover-card";
import type { ApprovalQueueItem } from "./approval-takeover-model";
import { usePadBindingStore } from "../../keys/pad-binding-store";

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
        "console.approval.tool.runCommand": "Run command",
        "console.approval.tool.editFile": "Edit file",
        "console.approval.tool.writeFile": "Write file",
        "console.approval.tool.readFile": "Read file",
        "console.approval.tool.networkRequest": "Network request",
      })[key] ??
      fallback ??
      key,
  }),
}));

vi.mock("@/components/markdown/renderer", () => ({
  MarkdownRenderer: ({ text }: { text: string }) => <span>{text}</span>,
}));

/** The props that never reach the DOM: a button's hit slop (card R2-03). */
const buttonHitSlops = vi.hoisted(() => new Map<string, unknown>());

vi.mock("@/components/ui/button", async () => {
  const actual =
    await vi.importActual<typeof import("@/components/ui/button")>("@/components/ui/button");
  const { createElement } = await import("react");
  return {
    ...actual,
    Button: (props: React.ComponentProps<typeof actual.Button>) => {
      if (props.testID) buttonHitSlops.set(props.testID, props.hitSlop);
      return createElement(actual.Button, props);
    },
  };
});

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

/**
 * The state card R2-05 is measured on: four options, each with a two-line description. Its own
 * key, so the shared draft cache does not carry answers between the tests.
 */
const QUESTION_WITH_DESCRIPTIONS: PendingPermission = {
  ...QUESTION_PERMISSION,
  key: "perm-question-descriptions",
  request: {
    ...QUESTION_PERMISSION.request,
    id: "req-q1-descriptions",
    input: {
      questions: [
        {
          question: "How should the rounding work?",
          header: "Rounding",
          options: [
            {
              label: "Round half up",
              description: "Round to the nearest cent, halves up. Matches the ledger service.",
            },
            {
              label: "Round half even",
              description: "Banker's rounding: halves go to the even digit.",
            },
            {
              label: "Truncate",
              description: "Drop everything past the cent.",
            },
            {
              label: "Keep the fraction",
              description: "Store the exact amount and format it at display time.",
            },
          ],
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
    buttonHitSlops.clear();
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

  it("puts the provider's two actions in one bar, dismiss on the pad's B and allow on its A", () => {
    render(
      <ApprovalTakeoverCard
        item={createItem(TOOL_PERMISSION)}
        controller={createController()}
        position={1}
        total={1}
      />,
    );
    const bar = container.querySelector('[data-testid="approval-takeover-actions"]') as HTMLElement;
    expect(bar).not.toBeNull();
    // One line: the bar's own 6dp padding either side of the 32dp buttons.
    expect(bar.style.borderTopWidth).toBe("1px");
    expect(bar.style.paddingTop).toBe("6px");
    expect(bar.style.paddingLeft).toBe("12px");

    const buttons = Array.from(bar.querySelectorAll('[data-testid^="permission-request-"]'));
    expect(buttons.map((button) => button.getAttribute("data-testid"))).toEqual([
      "permission-request-deny",
      "permission-request-action-allow",
    ]);
    const [deny, allow] = buttons as HTMLElement[];
    expect(deny.querySelector('[data-testid="key-hint-B"]')).not.toBeNull();
    expect(allow.querySelector('[data-testid="key-hint-A"]')).not.toBeNull();
    expect(deny.querySelector('[data-testid="key-hint-A"]')).toBeNull();
    expect(allow.querySelector('[data-testid="key-hint-B"]')).toBeNull();
    // The buttons hang on the bar's right end as wide as their labels: they no longer divide the
    // row between them, and the allow side is the filled one.
    const row = bar.children[0] as HTMLElement;
    expect(row.style.justifyContent).toBe("flex-end");
    expect((deny.parentElement as HTMLElement).style.flexGrow).toBe("");
    expect((allow.parentElement as HTMLElement).style.flexGrow).toBe("");
    expect(deny.style.flexGrow).toBe("");
    expect(allow.style.flexGrow).toBe("");
    expect(deny.style.height).toBe("32px");
    expect(allow.style.height).toBe("32px");
    expect(deny.style.minWidth).toBe("72px");
    // The allow side is the filled one: the accent, not the lighter dismiss surface.
    expect(allow.style.backgroundColor).toBe("rgb(37, 99, 235)");
    expect(deny.style.backgroundColor).not.toBe(allow.style.backgroundColor);
    // 卡 R2-03：32dp 按钮的命中区撑满 44dp 的条高，左右各 8dp。
    for (const id of ["permission-request-deny", "permission-request-action-allow"]) {
      expect(buttonHitSlops.get(id)).toEqual({ top: 6, bottom: 6, left: 8, right: 8 });
    }
  });

  it("gives a third action its own row instead of squeezing the labels", () => {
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
    const bar = container.querySelector('[data-testid="approval-takeover-actions"]') as HTMLElement;
    // The bar's own children are its rows; each row may hold a cursor wrapper per button.
    const rows = Array.from(bar.children) as HTMLElement[];
    const rowOf = (testID: string) =>
      rows.findIndex((row) => row.querySelector(`[data-testid="${testID}"]`) !== null);
    // Dismiss keeps the left end; the provider's first allow keeps the right one.
    expect(rowOf("permission-request-deny")).toBe(0);
    expect(rowOf("permission-request-action-always")).toBe(0);
    expect(rowOf("permission-request-action-once")).toBe(1);
    // Only the two ends carry a letter.
    expect(
      container
        .querySelector('[data-testid="permission-request-action-always"]')
        ?.querySelector('[data-testid^="key-hint-"]'),
    ).toBeNull();
    expect(
      container
        .querySelector('[data-testid="permission-request-action-once"]')
        ?.querySelector('[data-testid="key-hint-A"]'),
    ).not.toBeNull();
  });

  it("prints the tool's arguments on a code surface instead of the detail view", () => {
    const permission: PendingPermission = {
      ...TOOL_PERMISSION,
      request: {
        ...TOOL_PERMISSION.request,
        input: { command: "adb shell input keyevent KEYCODE_BACK" },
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
    const preview = container.querySelector(
      '[data-testid="approval-takeover-preview"]',
    ) as HTMLElement;
    expect(preview).not.toBeNull();
    expect(preview.textContent).toContain("adb shell input keyevent KEYCODE_BACK");
    // R1-10: a command tool's arguments are the command, not `{ "command": … }` around it.
    expect(preview.textContent).not.toContain("command");
    // Six lines of `fontSize.code` text plus its 12dp padding.
    expect(TAKEOVER_PREVIEW_MAX_HEIGHT).toBe(132);
    // The preview scrolls inside the body; the action bar stays pinned below it.
    const scroll = container.querySelector(
      '[data-testid="approval-takeover-scroll"]',
    ) as HTMLElement;
    expect(scroll.contains(preview)).toBe(true);
    expect(scroll.querySelector('[data-testid="permission-request-action-allow"]')).toBeNull();
  });

  it("keeps the JSON preview for a tool whose arguments carry no command", () => {
    const permission: PendingPermission = {
      ...TOOL_PERMISSION,
      request: {
        ...TOOL_PERMISSION.request,
        name: "read_file",
        input: { path: "src/index.ts", limit: 40 },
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
    const preview = container.querySelector(
      '[data-testid="approval-takeover-preview"]',
    ) as HTMLElement;
    expect(preview.textContent).toContain('"path": "src/index.ts"');
    expect(container.querySelector('[data-testid="approval-takeover-tool"]')?.textContent).toBe(
      "Read file",
    );
  });

  it("names the tool in one line above the provider's own description", () => {
    const permission: PendingPermission = {
      ...TOOL_PERMISSION,
      request: {
        ...TOOL_PERMISSION.request,
        title: "Run command: adb shell input keyevent",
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
    // R1-10: the first line names the tool; the provider's title, arguments and all, no longer
    // heads the card as a second copy of the preview underneath it.
    const tool = container.querySelector('[data-testid="approval-takeover-tool"]') as HTMLElement;
    expect(tool.textContent).toBe("Run command");
    expect(container.textContent).not.toContain("Run command: adb shell input keyevent");
    // One line: react-native-web's single-line text takes the nowrap/ellipsis pair.
    expect(getComputedStyle(tool).whiteSpace).toBe("nowrap");
    expect(getComputedStyle(tool).textOverflow).toBe("ellipsis");
    // The provider's description is still the line under it. Its three-line clamp has no jsdom
    // reading (`-webkit-line-clamp` is not in jsdom's computed style); screenshot 26 covers it.
    expect(within(container).getByText("Run adb shell")).not.toBeNull();
  });

  it("gives the question form the action bar, with the pad's letters on its ends", () => {
    render(
      <ApprovalTakeoverCard
        item={createItem(QUESTION_PERMISSION)}
        controller={createController()}
        position={1}
        total={1}
      />,
    );
    const actionBar = container.querySelector(
      '[data-testid="question-form-actions"]',
    ) as HTMLElement;
    expect(actionBar).not.toBeNull();
    // 44dp bar, one line above it, both buttons 32dp tall, as wide as their labels and hung right.
    expect(actionBar.style.height).toBe("44px");
    expect(actionBar.style.borderTopWidth).toBe("1px");
    expect(actionBar.style.paddingLeft).toBe("12px");
    expect(actionBar.style.justifyContent).toBe("flex-end");
    const dismiss = container.querySelector('[data-testid="question-form-dismiss"]') as HTMLElement;
    const submit = container.querySelector(
      '[data-testid="question-form-primary-action"]',
    ) as HTMLElement;
    // Each button sits in the cursor's wrapper, which is the button's own size now.
    expect(dismiss.parentElement?.parentElement).toBe(actionBar);
    expect(submit.parentElement?.parentElement).toBe(actionBar);
    expect((dismiss.parentElement as HTMLElement).style.flexGrow).toBe("");
    expect((submit.parentElement as HTMLElement).style.flexGrow).toBe("");
    expect(dismiss.style.height).toBe("32px");
    expect(submit.style.height).toBe("32px");
    expect(dismiss.style.flexGrow).toBe("");
    expect(submit.style.flexGrow).toBe("");
    expect(dismiss.style.minWidth).toBe("72px");
    expect(submit.style.minWidth).toBe("72px");
    // Ⓑ on the dismiss-shaped action, Ⓐ on the one the pad's A triggers.
    expect(dismiss.querySelector('[data-testid="key-hint-B"]')).not.toBeNull();
    expect(submit.querySelector('[data-testid="key-hint-A"]')).not.toBeNull();
    // 卡 R2-03：两个 32dp 按钮的命中区都撑满 44dp 的条高，左右各 8dp。
    for (const id of ["question-form-dismiss", "question-form-primary-action"]) {
      expect(buttonHitSlops.get(id)).toEqual({ top: 6, bottom: 6, left: 8, right: 8 });
    }
  });

  it("fills the page instead of taking a share of it", () => {
    // F-02 drops the 60% cap and the 121dp chrome estimate: the card owns the conversation page
    // below its header, and only its body scrolls.
    render(
      <ApprovalTakeoverCard
        item={createItem(QUESTION_PERMISSION)}
        controller={createController()}
        position={1}
        total={1}
      />,
    );
    const takeover = container.querySelector('[data-testid="approval-takeover"]') as HTMLElement;
    expect(takeover.style.position).not.toBe("absolute");
    expect(takeover.style.flexGrow).toBe("1");
    // No border of its own: the page header's line is the only one above the card.
    expect(takeover.style.borderTopWidth).not.toBe("1px");

    const questionCard = container.querySelector(
      '[data-testid="question-form-card"]',
    ) as HTMLElement;
    expect(questionCard.style.flexGrow).toBe("1");
    const questionScroll = container.querySelector(
      '[data-testid="question-form-scroll"]',
    ) as HTMLElement;
    expect(questionScroll.style.maxHeight).toBe("");
    expect(questionScroll.style.flexGrow).toBe("1");
  });

  it("drops the card's own title row, which repeated the agent name in the page header", () => {
    render(
      <ApprovalTakeoverCard
        item={createItem(QUESTION_PERMISSION)}
        controller={createController()}
        position={1}
        total={1}
      />,
    );
    expect(container.querySelector('[data-testid="approval-takeover-header"]')).toBeNull();
    expect(container.querySelector('[data-testid="approval-takeover-title"]')).toBeNull();
    expect(container.textContent).not.toContain("ThorProject · Fixer");
  });

  it("keeps the queue position on the action bar when there is one question", () => {
    render(
      <ApprovalTakeoverCard
        item={createItem(QUESTION_PERMISSION)}
        controller={createController()}
        position={1}
        total={2}
      />,
    );
    const badge = container.querySelector('[data-testid="approval-takeover-queue-badge"]');
    expect(badge?.textContent).toBe("1/2");
    // A lone question has no pagination row, so "1/2" sits left of the dismiss button.
    expect(badge?.parentElement?.getAttribute("data-testid")).toBe("question-form-actions");
    expect(container.querySelector('[data-testid="question-form-nav-row"]')).toBeNull();
  });

  it("moves the queue position onto the pagination row when there are several questions", () => {
    const twoQuestions: PendingPermission = {
      ...QUESTION_PERMISSION,
      request: {
        ...QUESTION_PERMISSION.request,
        input: {
          questions: [
            {
              question: "Which component?",
              header: "Component",
              options: [{ label: "Console" }, { label: "Explorer" }],
              multiSelect: false,
            },
            {
              question: "Which layer?",
              header: "Layer",
              options: [{ label: "Card body" }, { label: "Message list" }],
              multiSelect: false,
            },
          ],
        },
      },
    };
    render(
      <ApprovalTakeoverCard
        item={createItem(twoQuestions)}
        controller={createController()}
        position={2}
        total={3}
      />,
    );
    const navRow = container.querySelector('[data-testid="question-form-nav-row"]') as HTMLElement;
    expect(navRow).not.toBeNull();
    // R1-09: a 40dp pagination row (a 32dp pill on it), gutter either side.
    expect(navRow.style.height).toBe("40px");
    expect(navRow.style.paddingLeft).toBe("12px");
    const pill = container.querySelector(
      '[data-testid="question-form-question-nav-2"]',
    ) as HTMLElement;
    expect(pill.style.minHeight).toBe("32px");
    // R1-03: a capsule, so the cursor's ring can be one too.
    expect(pill.style.borderTopLeftRadius).toBe("9999px");
    const badge = container.querySelector('[data-testid="approval-takeover-queue-badge"]');
    expect(badge?.textContent).toBe("2/3");
    expect(badge?.parentElement?.getAttribute("data-testid")).toBe("question-form-nav-row");
    expect(container.querySelector('[data-testid="question-form-question-nav-2"]')).not.toBeNull();
  });

  it("prints a question's options as plain text on back-to-back rows", () => {
    render(
      <ApprovalTakeoverCard
        item={createItem(QUESTION_PERMISSION)}
        controller={createController()}
        position={1}
        total={1}
      />,
    );
    const labels = Array.from(
      container.querySelectorAll('[data-testid="question-form-option-label"]'),
    ) as HTMLElement[];
    expect(labels.map((label) => label.textContent)).toEqual(["Console", "Explorer", "Composer"]);
    // R1-09: the name is one `lg` foreground line, not the markdown renderer's output, which
    // turned file-shaped labels into file links the cursor could not open. (The test theme's `lg`
    // is 18.) R2-05 gives that line a 24dp line box.
    expect(labels[0].style.fontSize).toBe("18px");
    expect(labels[0].style.lineHeight).toBe("24px");
    expect(labels[0].style.color).toBe("rgb(17, 17, 17)");
    expect(labels[0].querySelector("span")).toBeNull();
    expect(container.querySelector("a")).toBeNull();
    // Rows sit back to back: react-native-web prints no gap declaration for a zero gap, where the
    // timeline's card prints `4px`.
    const rows = labels.map((label) => label.closest('[role="radio"]') as HTMLElement);
    expect(rows.every((row) => row !== null)).toBe(true);
    expect(rows[0].parentElement?.style.gap).toBe("");
  });

  it("fits three options above the fold: 54dp rows, one description line, 8dp around the question", () => {
    render(
      <ApprovalTakeoverCard
        item={createItem(QUESTION_WITH_DESCRIPTIONS)}
        controller={createController()}
        position={1}
        total={1}
      />,
    );
    const labels = Array.from(
      container.querySelectorAll('[data-testid="question-form-option-label"]'),
    ) as HTMLElement[];
    expect(labels).toHaveLength(4);
    const rows = labels.map((label) => label.closest('[role="radio"]') as HTMLElement);
    // 6 + 24 (title) + 18 (description) + 6 = 54dp per option, back to back.
    for (const row of rows) {
      expect(row.style.minHeight).toBe("54px");
      expect(row.style.paddingTop).toBe("6px");
      expect(row.style.paddingBottom).toBe("6px");
    }
    expect(rows[0].parentElement?.style.gap).toBe("");

    const descriptions = Array.from(
      container.querySelectorAll('[data-testid="question-form-option-description"]'),
    ) as HTMLElement[];
    expect(descriptions).toHaveLength(4);
    for (const description of descriptions) {
      // The test theme's `sm` is 14 and its muted colour is #666; the line box is the card's own.
      expect(description.style.fontSize).toBe("14px");
      expect(description.style.lineHeight).toBe("18px");
      expect(description.style.color).toBe("rgb(102, 102, 102)");
      // One line, ellipsised: the pair react-native-web prints for `numberOfLines={1}`.
      expect(getComputedStyle(description).whiteSpace).toBe("nowrap");
      expect(getComputedStyle(description).textOverflow).toBe("ellipsis");
    }

    // The question keeps 8dp above and below itself instead of the body's old 12dp padding.
    const prompt = container.querySelector(
      '[data-testid="question-form-current-question"]',
    ) as HTMLElement;
    expect(prompt.style.paddingTop).toBe("8px");
    expect(prompt.style.paddingBottom).toBe("8px");
  });

  it("expands only the picked option's description", () => {
    render(
      <ApprovalTakeoverCard
        item={createItem(QUESTION_WITH_DESCRIPTIONS)}
        controller={createController()}
        position={1}
        total={1}
      />,
    );
    const descriptions = () =>
      Array.from(
        container.querySelectorAll('[data-testid="question-form-option-description"]'),
      ) as HTMLElement[];
    const expanded = () =>
      descriptions().map((description) => getComputedStyle(description).whiteSpace !== "nowrap");

    expect(expanded()).toEqual([false, false, false, false]);

    const second = within(container).getByRole("radio", { name: "Round half even" });
    act(() => second.click());

    // Picking is the user's action, so it gets the whole description; the others keep one line.
    expect(expanded()).toEqual([false, true, false, false]);
    clearQuestionFormDraft(JSON.stringify(["", QUESTION_WITH_DESCRIPTIONS.key]));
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

    const questionScroll = container.querySelector('[data-testid="question-form-scroll"]');
    const submit = container.querySelector('[data-testid="question-form-primary-action"]');
    expect(questionScroll).not.toBeNull();
    expect(
      questionScroll?.querySelector('[data-testid="question-form-primary-action"]'),
    ).toBeNull();
    expect(submit).not.toBeNull();
  });

  it("gives a plan request the same frame, with the plan in the body and no JSON preview", () => {
    const plan: PendingPermission = {
      key: "perm-plan-1",
      agentId: "agent-1",
      request: {
        id: "req-plan",
        provider: "claude",
        kind: "plan",
        name: "ExitPlanMode",
        input: { plan: "Move the card into the page" },
      },
    };
    render(
      <ApprovalTakeoverCard
        item={createItem(plan)}
        controller={createController()}
        position={1}
        total={1}
      />,
    );
    const frame = container.querySelector(
      '[data-testid="permission-takeover-card"]',
    ) as HTMLElement;
    expect(frame).not.toBeNull();
    expect(container.querySelector('[data-testid="permission-plan-card"]')).not.toBeNull();
    // The plan text is the card; printing the request input as JSON would show it twice.
    expect(container.querySelector('[data-testid="approval-takeover-preview"]')).toBeNull();
    const bar = container.querySelector('[data-testid="approval-takeover-actions"]') as HTMLElement;
    expect(bar.querySelector('[data-testid="key-hint-B"]')).not.toBeNull();
    expect(bar.querySelector('[data-testid="key-hint-A"]')).not.toBeNull();
  });

  it("displays swapped physical A/B letters on action buttons when swapAB is enabled", () => {
    usePadBindingStore.getState().setSwapAB(true);
    try {
      const plan: PendingPermission = {
        key: "perm-plan-swap",
        agentId: "agent-1",
        request: {
          id: "req-plan-swap",
          provider: "claude",
          kind: "plan",
          name: "ExitPlanMode",
          input: { plan: "Check swapped hints" },
        },
      };
      render(
        <ApprovalTakeoverCard
          item={createItem(plan)}
          controller={createController()}
          position={1}
          total={1}
        />,
      );

      const bar = container.querySelector(
        '[data-testid="approval-takeover-actions"]',
      ) as HTMLElement;
      expect(bar.querySelector('[data-testid="key-hint-B"]')?.textContent).toBe("A");
      expect(bar.querySelector('[data-testid="key-hint-A"]')?.textContent).toBe("B");
    } finally {
      usePadBindingStore.getState().resetAll();
    }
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
