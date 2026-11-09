/** @vitest-environment jsdom */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { within } from "@testing-library/dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useApprovalTakeoverSelection } from "@/agent-stream/approval-takeover-selection";
import { permissionIdentity } from "@/agent-stream/permission-request-controller";
import { PendingPermissionCards } from "@/agent-stream/pending-permission-cards";
import { __setThorDualActiveForTest } from "@/dual-top-clean";
import type { PendingPermission } from "@/types/shared";
import { ApprovalCardBoundary } from "./approval-card-boundary";
import { useBottomOwnsRequest } from "./use-bottom-owns-request";

vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useTranslation: () => ({
    t: (key: string, fallback?: string) =>
      ({
        "agentStream.permission.required": "Permission Required",
        "agentStream.permission.question": "How do you want to proceed?",
        "message.question.submit": "Submit",
        "message.question.dismiss": "Dismiss",
      })[key] ??
      fallback ??
      key,
  }),
}));

const QUESTION_PERMISSION: PendingPermission = {
  key: "request-1",
  agentId: "agent-1",
  request: {
    id: "question-1",
    provider: "pi",
    kind: "question",
    name: "Question",
    title: "Question title",
    input: {
      questions: [
        {
          question: "Which component?",
          header: "Component",
          options: [{ label: "Console" }, { label: "Explorer" }],
          multiSelect: false,
        },
      ],
    },
  },
};

function ThrowingApprovalCard(): null {
  useBottomOwnsRequest("server-1", "request-1");
  throw new Error("question card failed to render");
}

function WorkingApprovalCard() {
  useBottomOwnsRequest("server-1", "request-1");
  return <div data-testid="approval-card" />;
}

describe("approval card ownership boundary", () => {
  let container: HTMLDivElement;
  let root: Root;
  let queryClient: QueryClient;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    useApprovalTakeoverSelection.getState().setIdentity(null);
    __setThorDualActiveForTest(true);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    queryClient.clear();
    useApprovalTakeoverSelection.getState().setIdentity(null);
    __setThorDualActiveForTest(null);
  });

  it("does not make the upper card read-only when the lower card fails to render", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      act(() =>
        root.render(
          <ApprovalCardBoundary>
            <ThrowingApprovalCard />
          </ApprovalCardBoundary>,
        ),
      );

      expect(container.querySelector('[data-testid="approval-card"]')).toBeNull();
      expect(useApprovalTakeoverSelection.getState().identity).toBeNull();

      act(() =>
        root.render(
          <ApprovalCardBoundary key="working">
            <WorkingApprovalCard />
          </ApprovalCardBoundary>,
        ),
      );

      expect(container.querySelector('[data-testid="approval-card"]')).not.toBeNull();
      expect(useApprovalTakeoverSelection.getState().identity).toBe(
        permissionIdentity("server-1", "request-1"),
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("locks the invariant: upper card remains answerable while lower card is not mounted, and turns read-only once mounted", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      // 1. Lower card fails to render under boundary.
      act(() =>
        root.render(
          <QueryClientProvider client={queryClient}>
            <div>
              <div data-testid="top-screen">
                <PendingPermissionCards
                  permissions={[QUESTION_PERMISSION]}
                  client={null}
                  serverId="server-1"
                />
              </div>
              <div data-testid="bottom-screen">
                <ApprovalCardBoundary key="failing">
                  <ThrowingApprovalCard />
                </ApprovalCardBoundary>
              </div>
            </div>
          </QueryClientProvider>,
        ),
      );

      const topScreen = container.querySelector('[data-testid="top-screen"]') as HTMLElement;
      const topView = within(topScreen);

      // Top card has NOT been made read-only: submit button is visible and option can be selected.
      expect(
        topScreen.querySelector('[data-testid="question-form-primary-action"]'),
      ).not.toBeNull();
      const option = topView.getByRole("radio", { name: "Console" });
      act(() => option.click());
      expect(option.getAttribute("aria-checked")).toBe("true");

      // 2. Lower card successfully mounts.
      act(() =>
        root.render(
          <QueryClientProvider client={queryClient}>
            <div>
              <div data-testid="top-screen">
                <PendingPermissionCards
                  permissions={[QUESTION_PERMISSION]}
                  client={null}
                  serverId="server-1"
                />
              </div>
              <div data-testid="bottom-screen">
                <ApprovalCardBoundary key="working">
                  <WorkingApprovalCard />
                </ApprovalCardBoundary>
              </div>
            </div>
          </QueryClientProvider>,
        ),
      );

      // Now lower card committed: top card turns read-only and action button is gone.
      expect(useApprovalTakeoverSelection.getState().identity).toBe(
        permissionIdentity("server-1", "request-1"),
      );
      expect(topScreen.querySelector('[data-testid="question-form-primary-action"]')).toBeNull();

      // 3. Lower card unmounts: top card returns to editable.
      act(() =>
        root.render(
          <QueryClientProvider client={queryClient}>
            <div>
              <div data-testid="top-screen">
                <PendingPermissionCards
                  permissions={[QUESTION_PERMISSION]}
                  client={null}
                  serverId="server-1"
                />
              </div>
              <div data-testid="bottom-screen" />
            </div>
          </QueryClientProvider>,
        ),
      );

      expect(useApprovalTakeoverSelection.getState().identity).toBeNull();
      expect(
        topScreen.querySelector('[data-testid="question-form-primary-action"]'),
      ).not.toBeNull();
    } finally {
      errorSpy.mockRestore();
    }
  });
});
