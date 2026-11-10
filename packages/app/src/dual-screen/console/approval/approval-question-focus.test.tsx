/** @vitest-environment jsdom */
import React, { act, useEffect, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PendingPermission } from "@/types/shared";
import {
  QuestionFormCard,
  clearQuestionFormDraft,
  QUESTION_DISMISS_FOCUS_ID,
  QUESTION_PRIMARY_FOCUS_ID,
  questionOptionFocusId,
} from "@/components/question-form-card";
import type { FocusSlot, FocusSlotSpec } from "@/components/ui/focus-slot";
import { thorFocus } from "../../focus/focus-store";
import { ThorFocusScope, useThorFocusRegistration } from "../../focus/thor-focus-scope";

vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) =>
      ({
        "message.question.submit": "Submit",
        "message.question.dismiss": "Dismiss",
        "message.question.next": "Next",
        "message.question.otherPlaceholder": "Other",
        "message.question.answerPlaceholder": "Answer",
      })[key] ??
      fallback ??
      key,
  }),
}));

vi.mock("@/components/markdown/renderer", () => ({
  MarkdownRenderer: ({ text }: { text: string }) => <span>{text}</span>,
}));

/** Four stops under a question, then the action bar's two buttons — the lower card's own layout. */
const OPTION_COUNT = 3;

const QUESTION_PERMISSION: PendingPermission = {
  key: "perm-question-focus",
  agentId: "agent-1",
  request: {
    id: "req-question-focus",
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

const DRAFT_KEY = JSON.stringify(["", QUESTION_PERMISSION.key]);
/** An 18dp pill on the pagination row above the body. */
const NAV_PILL = { x: 12, y: 60, width: 120, height: 32 };
/** The card's rows are the screen's width, so both action buttons hang under their right half. */
const BODY_LEFT = 12;
const BODY_WIDTH = 510;
/**
 * The compact action bar: 32dp buttons hung on its right end, as wide as their labels. Ⓐ hangs
 * further out than Ⓑ, which is why the press into their row must still reach Ⓐ (card R1-03).
 */
const ACTION_Y = 400;
const ACTION_HEIGHT = 32;
const DISMISS_RECT = { x: 330, width: 80 };
const PRIMARY_RECT = { x: 418, width: 108 };

/**
 * The rect each stop would have on the device. jsdom lays nothing out, and the card's rows are the
 * cursor's business only through these rectangles — so the test states them, exactly as the real
 * `onLayout`/`measureInWindow` pair would.
 */
function rectFor(id: string): { x: number; y: number; width: number; height: number } {
  const option = /^question-form-option-0-(\d+)$/.exec(id);
  if (option) {
    return {
      x: BODY_LEFT,
      y: 120 + Number(option[1]) * 48,
      width: BODY_WIDTH,
      height: 48,
    };
  }
  if (id === "question-form-other-0") {
    return { x: BODY_LEFT, y: 120 + OPTION_COUNT * 48, width: BODY_WIDTH, height: 48 };
  }
  if (id.startsWith("question-form-nav-")) return NAV_PILL;
  // The two buttons hang on the bar's right end; both are under the option rows' middle.
  if (id === QUESTION_DISMISS_FOCUS_ID) {
    return { ...DISMISS_RECT, y: ACTION_Y, height: ACTION_HEIGHT };
  }
  if (id === QUESTION_PRIMARY_FOCUS_ID) {
    return { ...PRIMARY_RECT, y: ACTION_Y, height: ACTION_HEIGHT };
  }
  throw new Error(`no layout for ${id}`);
}

/** One stop of the test slot: registers like the real target, with the rect stated above. */
function TestFocusTarget({ spec, children }: { spec: FocusSlotSpec; children: ReactNode }) {
  const { setRect } = useThorFocusRegistration({
    id: spec.id,
    radius: 8,
    shape: spec.shape,
    initial: spec.initial,
    preferred: spec.preferred,
    disabled: spec.disabled,
    onActivate: spec.onActivate,
    scrollIntoView: spec.scrollIntoView,
  });
  const rect = rectFor(spec.id);
  const { x, y, width, height } = rect;
  useEffect(() => {
    setRect({ x, y, width, height });
  }, [height, setRect, width, x, y]);
  return <div data-testid={`target-${spec.id}`}>{children}</div>;
}

/** What the card handed the cursor, in the order it drew it. */
const specs: FocusSlotSpec[] = [];

/** The test's slot: it records each spec and measures it with the rects stated above. */
const slot: FocusSlot = (spec, node) => {
  specs.push(spec);
  return <TestFocusTarget spec={spec}>{node}</TestFocusTarget>;
};

describe("the cursor on the lower screen's question card (card R1-03)", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    specs.length = 0;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    thorFocus.reset();
    clearQuestionFormDraft(DRAFT_KEY);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    thorFocus.reset();
    clearQuestionFormDraft(DRAFT_KEY);
  });

  function render(permission: PendingPermission = QUESTION_PERMISSION) {
    act(() =>
      root.render(
        <ThorFocusScope root>
          <ThorFocusScope trap>
            <QuestionFormCard
              permission={permission}
              layout="takeover"
              onRespond={vi.fn()}
              isResponding={false}
              responseError={null}
              focusSlot={slot}
            />
          </ThorFocusScope>
        </ThorFocusScope>,
      ),
    );
  }

  function move(direction: "up" | "down" | "left" | "right") {
    act(() => thorFocus.move(direction));
    return thorFocus.getSnapshot().focusedId;
  }

  /** The answer the card has recorded, read off the row the user can see. */
  function isChecked(label: string): boolean {
    const row = Array.from(container.querySelectorAll('[role="radio"]')).find(
      (candidate) => candidate.getAttribute("aria-label") === label,
    );
    return row?.getAttribute("aria-checked") === "true";
  }

  it("walks the options and takes ↓ from the last one to Ⓐ (screenshot 27f)", () => {
    render();

    expect(move("down")).toBe(questionOptionFocusId(0, 0));
    // Answer the question first: Ⓐ is disabled until it has an answer, so the tie with Ⓑ only
    // exists once the cursor can reach it.
    act(() => thorFocus.activate());
    expect(isChecked("Console")).toBe(true);

    expect(move("down")).toBe(questionOptionFocusId(0, 1));
    expect(move("down")).toBe(questionOptionFocusId(0, 2));
    expect(move("down")).toBe("question-form-other-0");
    // Both buttons are on the same row below the options; Ⓐ hangs further right, and the
    // preferred one takes the press anyway.
    expect(move("down")).toBe(QUESTION_PRIMARY_FOCUS_ID);
  });

  it("lands on Ⓑ instead while Ⓐ has nothing to submit", () => {
    render();

    expect(move("down")).toBe(questionOptionFocusId(0, 0));
    expect(move("down")).toBe(questionOptionFocusId(0, 1));
    expect(move("down")).toBe(questionOptionFocusId(0, 2));
    expect(move("down")).toBe("question-form-other-0");
    expect(move("down")).toBe(QUESTION_DISMISS_FOCUS_ID);
  });

  it("keeps ← → inside the action bar, and ↑ from Ⓑ back to the last row (card R2-06)", () => {
    render();

    expect(move("down")).toBe(questionOptionFocusId(0, 0));
    expect(move("down")).toBe(questionOptionFocusId(0, 1));
    expect(move("down")).toBe(questionOptionFocusId(0, 2));
    expect(move("down")).toBe("question-form-other-0");
    // Nothing answered yet, so Ⓐ is not a stop and Ⓑ is the bar's only button.
    expect(move("down")).toBe(QUESTION_DISMISS_FOCUS_ID);
    // → must not leave the bar for the "其他…" row above it. There is nothing beside Ⓑ to reach, and
    // a sideways press never changes line.
    expect(move("right")).toBe(QUESTION_DISMISS_FOCUS_ID);
    // ↑ goes back into the body, to the row directly above the bar.
    expect(move("up")).toBe("question-form-other-0");
    expect(thorFocus.getSnapshot().visible).toBe(true);
    // And once more onto the last option, which the body then reveals whole.
    expect(move("up")).toBe(questionOptionFocusId(0, 2));
    expect(thorFocus.getSnapshot().visible).toBe(true);
    expect(thorFocus.getSnapshot().ring).not.toBeNull();
  });

  it("moves between the two action buttons, and A presses only the one it is on", () => {
    render();
    expect(move("down")).toBe(questionOptionFocusId(0, 0));
    act(() => thorFocus.activate());
    expect(move("down")).toBe(questionOptionFocusId(0, 1));

    // A on the focused option toggles that option — it does not dismiss the card.
    act(() => thorFocus.activate());
    expect(isChecked("Explorer")).toBe(true);
    expect(isChecked("Console")).toBe(false);
    expect(thorFocus.getSnapshot().focusedId).toBe(questionOptionFocusId(0, 1));

    move("down");
    move("down");
    move("down");
    expect(thorFocus.getSnapshot().focusedId).toBe(QUESTION_PRIMARY_FOCUS_ID);
    expect(move("left")).toBe(QUESTION_DISMISS_FOCUS_ID);
    expect(move("right")).toBe(QUESTION_PRIMARY_FOCUS_ID);
  });

  it("gives the pagination row's pills the ring shape of a pill (R1-04, finished here)", () => {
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
    render(twoQuestions);

    const pills = specs.filter((spec) => spec.id.startsWith("question-form-nav-"));
    expect(pills).toHaveLength(2);
    expect(pills.map((pill) => pill.shape)).toEqual(["pill", "pill"]);
    // The pagination row is above the body, so a pill's ring is not one the body clips.
    expect(pills.every((pill) => pill.clipped === undefined)).toBe(true);
  });

  it("hands the body's rows to the clipped layer, and keeps the bar's buttons out of it", () => {
    render();

    const byId = new Map(specs.map((spec) => [spec.id, spec]));
    // The rows inside the scrolling body are revealed whole before the ring is drawn, and their
    // ring belongs to the body's own layer.
    for (const id of [
      questionOptionFocusId(0, 0),
      questionOptionFocusId(0, 1),
      "question-form-other-0",
    ]) {
      expect(byId.get(id)?.clipped).toBe(true);
      expect(byId.get(id)?.scrollIntoView).toBeTypeOf("function");
    }
    // The action bar is outside the body: it never scrolls and nothing clips its ring.
    for (const id of [QUESTION_DISMISS_FOCUS_ID, QUESTION_PRIMARY_FOCUS_ID]) {
      expect(byId.get(id)?.clipped).toBeUndefined();
      expect(byId.get(id)?.scrollIntoView).toBeUndefined();
    }
    // Ⓐ wins the tie with Ⓑ and is not a stop while it is disabled; Ⓑ is a stop either way.
    expect(byId.get(QUESTION_PRIMARY_FOCUS_ID)?.preferred).toBe(true);
    expect(byId.get(QUESTION_PRIMARY_FOCUS_ID)?.disabled).toBe(true);
    expect(byId.get(QUESTION_DISMISS_FOCUS_ID)?.disabled).toBe(false);
  });
});
