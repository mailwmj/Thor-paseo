/** @vitest-environment jsdom */
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GitAction, GitActionId, GitActions } from "@/git/policy";

const state = vi.hoisted(() => ({
  gitActions: null as unknown as GitActions,
  surfaceProps: null as Record<string, unknown> | null,
  controllerInput: null as Record<string, unknown> | null,
  files: [] as unknown[],
  diffLoading: false,
  directory: "/work/thor" as string | null,
}));

vi.mock("@/git/use-actions", () => ({
  useGitActionsController: (input: Record<string, unknown>) => {
    state.controllerInput = input;
    return { gitActions: state.gitActions, branchLabel: "main", isGit: true };
  },
  useGitActionRunner: () => (gitAction: GitAction) => {
    if (gitAction.disabled || gitAction.unavailableMessage) return;
    gitAction.handler();
  },
}));

vi.mock("@/git/diff-pane", () => ({
  ControlledChangesSurface: (props: Record<string, unknown>) => {
    state.surfaceProps = props;
    return <div data-testid="changes-surface" />;
  },
}));

vi.mock("@/git/use-status-query", () => ({
  useCheckoutStatusQuery: () => ({
    status: { repoRoot: "/work/thor", upstreamRef: "refs/remotes/origin/main" },
  }),
}));

vi.mock("@/git/use-diff-query", () => ({
  useCheckoutDiffQuery: () => ({ files: state.files, isLoading: state.diffLoading }),
}));

vi.mock("@/git/action-icons", () => ({ GIT_ACTION_ICONS: {} }));

vi.mock("@/stores/session-store-hooks", () => ({
  useWorkspaceDirectory: () => state.directory,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, values?: { count?: number }) =>
      values?.count === undefined ? key : `${key}:${values.count}`,
  }),
}));

import {
  getBottomConfirmSnapshot,
  resetBottomConfirmDialogs,
  settleBottomConfirm,
} from "../overlays/bottom-confirm-dialog";
import { visibleWorkspaceStore } from "../shared/visible-workspace";
import { ConsoleGitTab } from "./console-git-tab";

function action(id: GitActionId, overrides: Partial<GitAction> = {}): GitAction {
  return {
    id,
    label: `label-${id}`,
    pendingLabel: `pending-${id}`,
    successLabel: `done-${id}`,
    disabled: false,
    status: "idle",
    startsGroup: false,
    handler: vi.fn(),
    ...overrides,
  };
}

function setActions(overrides: Partial<Record<GitActionId, Partial<GitAction>>> = {}) {
  const commit = action("commit", overrides.commit);
  const push = action("push", overrides.push);
  const pull = action("pull", overrides.pull);
  state.gitActions = { primary: commit, secondary: [pull, push], menu: [] };
  return { commit, push, pull };
}

let unpublish: (() => void) | null = null;

beforeEach(() => {
  vi.stubGlobal("React", React);
  state.surfaceProps = null;
  state.controllerInput = null;
  state.files = [{ path: "a.ts" }, { path: "b.ts" }, { path: "c.ts" }];
  state.diffLoading = false;
  state.directory = "/work/thor";
  unpublish = visibleWorkspaceStore.publish({
    selection: { serverId: "host", workspaceId: "ws" },
    ready: true,
  });
});

afterEach(() => {
  cleanup();
  unpublish?.();
  unpublish = null;
  resetBottomConfirmDialogs();
});

function activeConfirm() {
  const active = getBottomConfirmSnapshot().active;
  if (!active) throw new Error("no confirmation is open");
  return active;
}

describe("ConsoleGitTab", () => {
  it("builds its controller from the selection the upper screen published, with no route", () => {
    setActions();
    render(<ConsoleGitTab />);
    expect(state.controllerInput).toMatchObject({
      serverId: "host",
      cwd: "/work/thor",
      activeWorkspaceSelection: { serverId: "host", workspaceId: "ws" },
    });
  });

  it("renders the reused changes surface as a tree that opens no diff", () => {
    setActions();
    render(<ConsoleGitTab />);
    expect(state.surfaceProps).toMatchObject({
      serverId: "host",
      workspaceId: "ws",
      cwd: "/work/thor",
      presentation: "tree",
      hideGitActions: true,
    });
    const onSelect = state.surfaceProps?.onSelectDiffFile as (path: string) => void;
    expect(() => onSelect("a.ts")).not.toThrow();
  });

  it("renders nothing to act on while the upper screen has no ready workspace", () => {
    setActions();
    unpublish?.();
    unpublish = null;
    render(<ConsoleGitTab />);
    expect(screen.getByTestId("console-tab-content-git")).toBeTruthy();
    expect(screen.queryByTestId("console-git-commit")).toBeNull();
    expect(state.surfaceProps).toBeNull();
  });

  it("asks before committing, with repository, branch, remote, file count and the auto message", async () => {
    const { commit } = setActions();
    render(<ConsoleGitTab />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("console-git-commit"));
    });
    const request = activeConfirm();
    expect(request.input.title).toBe("label-commit");
    expect(request.input.message).toBe(
      "thor · main → origin/main\nconsole.git.filesChanged:3\nconsole.git.commitMessageAuto",
    );
    expect(commit.handler).not.toHaveBeenCalled();
  });

  it.each(["commit", "push", "pull"] as const)(
    "calls no handler when the %s confirmation is cancelled",
    async (id) => {
      const actions = setActions();
      render(<ConsoleGitTab />);
      await act(async () => {
        fireEvent.click(screen.getByTestId(`console-git-${id}`));
      });
      await act(async () => {
        settleBottomConfirm(activeConfirm().id, false);
      });
      expect(actions.commit.handler).not.toHaveBeenCalled();
      expect(actions.push.handler).not.toHaveBeenCalled();
      expect(actions.pull.handler).not.toHaveBeenCalled();
      expect(screen.getByTestId("console-tab-content-git")).toBeTruthy();
    },
  );

  it.each(["commit", "push", "pull"] as const)(
    "calls the %s handler once after the confirmation is accepted",
    async (id) => {
      const actions = setActions();
      render(<ConsoleGitTab />);
      await act(async () => {
        fireEvent.click(screen.getByTestId(`console-git-${id}`));
      });
      await act(async () => {
        settleBottomConfirm(activeConfirm().id, true);
      });
      for (const key of ["commit", "push", "pull"] as const) {
        expect(actions[key].handler).toHaveBeenCalledTimes(key === id ? 1 : 0);
      }
    },
  );

  it("opens one confirmation however often a button is tapped while it is open", async () => {
    setActions();
    render(<ConsoleGitTab />);
    const push = screen.getByTestId("console-git-push");
    await act(async () => {
      fireEvent.click(push);
      fireEvent.click(push);
      fireEvent.click(screen.getByTestId("console-git-commit"));
    });
    expect(getBottomConfirmSnapshot().queued).toHaveLength(0);
    expect(getBottomConfirmSnapshot().active?.input.title).toBe("label-push");
  });

  it("disables a button while its action is pending and never asks", async () => {
    const { push } = setActions({ push: { disabled: true, status: "pending" } });
    render(<ConsoleGitTab />);
    const button = screen.getByTestId("console-git-push") as HTMLButtonElement;
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(button.textContent).toContain("pending-push");
    await act(async () => {
      fireEvent.click(button);
    });
    expect(getBottomConfirmSnapshot().active).toBeNull();
    expect(push.handler).not.toHaveBeenCalled();
  });

  it("disables the commit button when the policy offers no commit", () => {
    state.gitActions = { primary: null, secondary: [action("pull"), action("push")], menu: [] };
    render(<ConsoleGitTab />);
    expect(screen.getByTestId("console-git-commit").getAttribute("aria-disabled")).toBe("true");
  });
});
