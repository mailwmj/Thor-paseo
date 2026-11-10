/** @vitest-environment jsdom */
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GitAction, GitActionId, GitActions } from "@/git/policy";

const state = vi.hoisted(() => ({
  gitActions: null as unknown as GitActions,
  controllerInput: null as Record<string, unknown> | null,
  files: [] as unknown[],
  diffLoading: false,
  directory: "/work/thor" as string | null,
  statusDirty: true,
  aheadOfOrigin: 2 as number | null,
  updatePreferences: vi.fn(),
}));

const invalidateCheckoutGitQueries = vi.hoisted(() => vi.fn(async () => {}));

vi.mock("@/git/query-keys", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  invalidateCheckoutGitQueriesForClient: invalidateCheckoutGitQueries,
}));

/** The props that never reach the DOM: the bar's hit slop (card R2-03). */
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

vi.mock("@floating-ui/react-native", () => ({
  flip: () => ({}),
  offset: () => ({}),
  shift: () => ({}),
  size: () => ({}),
  useFloating: () => ({
    refs: { setFloating: () => {}, setOffsetParent: () => {} },
    floatingStyles: {},
    update: () => {},
  }),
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

vi.mock("@/git/use-status-query", () => ({
  useCheckoutStatusQuery: () => ({
    status: {
      repoRoot: "/work/thor",
      upstreamRef: "refs/remotes/origin/main",
      currentBranch: "main",
      isGit: true,
      isDirty: state.statusDirty,
      aheadBehind: { ahead: 2, behind: 0 },
      aheadOfOrigin: state.aheadOfOrigin,
    },
  }),
}));

vi.mock("@/git/use-diff-query", () => ({
  useCheckoutDiffQuery: () => ({ files: state.files, isLoading: state.diffLoading }),
}));

vi.mock("@/git/action-icons", () => ({ GIT_ACTION_ICONS: {} }));

vi.mock("@/stores/session-store-hooks", () => ({
  useWorkspaceDirectory: () => state.directory,
}));

vi.mock("@/stores/session-store-hooks/selectors", () => ({
  selectWorkspaceDirectory: () => state.directory,
}));

// The surface's own dependencies, so the real `ControlledChangesSurface` can render in jsdom.
vi.mock("@/git/use-working-diff", () => ({
  useWorkingDiff: () => ({
    status: { isGit: true, repoRoot: "/work/thor", currentBranch: "main" },
    isStatusLoading: false,
    isGit: true,
    notGit: false,
    statusErrorMessage: null,
    baseRef: undefined,
    currentBranchName: "main",
    diffMode: "uncommitted",
    selectUncommitted: () => {},
    selectBase: () => {},
    selectAll: () => {},
    files: state.files,
    treeFiles: state.files,
    diffPayloadError: null,
    diffTooLarge: false,
    isDiffLoading: state.diffLoading,
    reviewActions: {},
    reviewAttachment: null,
    reviewFeedback: { clearance: 0, model: null, state: {} },
  }),
  usePublishWorkingDiffAttachment: () => {},
}));

vi.mock("@/git/use-pr-status-query", () => ({
  selectPrHintFromStatus: () => null,
  useCheckoutPrStatusQuery: () => ({
    status: null,
    githubFeaturesEnabled: false,
    forge: null,
    authState: null,
    payloadError: null,
  }),
}));

vi.mock("@/git/commits-section/commits-section", () => ({
  CommitsSection: () => <div data-testid="commits-section" />,
}));

vi.mock("@/components/file-change-icon", () => ({ FileChangeIcon: () => null }));

vi.mock("@/review", () => ({
  ReviewCommentSheet: () => null,
  ReviewFeedbackAction: () => null,
}));

const branchSwitcher = vi.hoisted(() => ({ props: null as Record<string, unknown> | null }));

vi.mock("@/components/branch-switcher", () => ({
  BranchSwitcher: (props: Record<string, unknown>) => {
    branchSwitcher.props = props;
    return <div data-testid={String(props.testID)}>{String(props.currentBranchName)}</div>;
  },
}));
vi.mock("@/git/actions-split-button", () => ({ GitActionsSplitButton: () => null }));

vi.mock("@/hooks/use-settings", () => ({
  useAppSettings: () => ({
    settings: {
      codeFontSize: 13,
      monoFontFamily: "mono",
      pullRequestOpenLocation: "tab",
    },
  }),
}));

vi.mock("@/hooks/use-changes-preferences", () => ({
  useChangesPreferences: () => ({
    preferences: {
      layout: "unified",
      wrapLines: false,
      hideWhitespace: false,
      inlineDiff: false,
    },
    updatePreferences: state.updatePreferences,
  }),
}));

vi.mock("@/constants/layout", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useIsCompactFormFactor: () => true,
}));
vi.mock("@/contexts/toast-context", () => ({
  useToast: () => ({ error: vi.fn(), success: vi.fn() }),
}));
vi.mock("@/hooks/use-is-local-daemon", () => ({ useIsLocalDaemon: () => true }));
vi.mock("@/workspace/desktop-open-targets", () => ({
  useDesktopOpenTargets: () => ({ targets: [] }),
  openDesktopTarget: vi.fn(),
}));
vi.mock("@/hooks/use-file-download", () => ({ useFileDownload: () => vi.fn() }));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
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
import { THOR_BOTTOM } from "../shared/thor-ui";
import { ConsoleGitTab } from "./console-git-tab";
import { ControlledChangesSurface } from "@/git/diff-pane";
import { useWorkspaceLayoutStore } from "@/stores/workspace-layout-store";

const noop = () => {};
const SELECTION = { serverId: "host", workspaceId: "ws" };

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
let openTab: ReturnType<typeof vi.spyOn> | null = null;

beforeEach(() => {
  vi.stubGlobal("React", React);
  state.controllerInput = null;
  state.statusDirty = true;
  state.aheadOfOrigin = 2;
  invalidateCheckoutGitQueries.mockClear();
  buttonHitSlops.clear();
  state.files = [
    { path: "src/a.ts", isNew: false, isDeleted: false, additions: 1, deletions: 0, hunks: [] },
    { path: "src/b.ts", isNew: true, isDeleted: false, additions: 0, deletions: 2, hunks: [] },
    { path: "src/c.ts", isNew: false, isDeleted: false, additions: 3, deletions: 1, hunks: [] },
  ];
  state.diffLoading = false;
  state.directory = "/work/thor";
  openTab = vi.spyOn(useWorkspaceLayoutStore.getState(), "openTab");
  unpublish = visibleWorkspaceStore.publish({
    selection: { serverId: "host", workspaceId: "ws" },
    ready: true,
  });
});

afterEach(() => {
  cleanup();
  openTab?.mockRestore();
  openTab = null;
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
    render(<ConsoleGitTab onBack={noop} />);
    expect(state.controllerInput).toMatchObject({
      serverId: "host",
      cwd: "/work/thor",
      activeWorkspaceSelection: { serverId: "host", workspaceId: "ws" },
    });
  });

  it("draws the page header with the branch pill and no branch row of its own", () => {
    setActions();
    render(<ConsoleGitTab onBack={noop} />);

    // Card S-06: the branch lives in the header, so the surface's own branch row is gone while the
    // comparison row ("全部更改 / 刷新 / ⋯") stays.
    expect(screen.queryByTestId("changes-repository-header")).toBeNull();
    expect(screen.getByTestId("changes-header")).toBeTruthy();
    expect(screen.getByTestId("console-more-back-git")).toBeTruthy();
    // The same switcher the surface drew, now in the header: same scope, same branch label.
    expect(screen.getByTestId("console-git-branch").textContent).toBe("main");
    expect(branchSwitcher.props).toMatchObject({
      currentBranchName: "main",
      serverId: "host",
      workspaceId: "ws",
      workspaceDirectory: "/work/thor",
      isGitCheckout: true,
    });
  });

  it("puts the actions in a bar under the change list, as pull, push, commit", () => {
    setActions();
    render(<ConsoleGitTab onBack={noop} />);

    const bar = screen.getByTestId("console-git-action-bar");
    const labels = Array.from(bar.querySelectorAll("[data-testid^='console-git-']")).map((node) =>
      node.getAttribute("data-testid"),
    );
    expect(labels).toEqual(["console-git-pull", "console-git-push", "console-git-commit"]);
    expect(parseFloat(bar.style.height)).toBe(THOR_BOTTOM.actionBarHeight);
    // The bar follows the tree in the document, so the list keeps the height above it.
    const tree = screen.getByTestId("diff-tree-file-0");
    expect(tree.compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByTestId("console-git-commit").style.height).toBe(
      `${THOR_BOTTOM.actionButtonHeight}px`,
    );
    // The bar is 44dp tall and its buttons hang on the right end at their own width.
    expect(parseFloat(bar.style.height)).toBe(44);
    expect(bar.style.justifyContent).toBe("flex-end");
    expect(screen.getByTestId("console-git-commit").style.flexGrow).toBe("");
    expect(screen.getByTestId("console-git-commit").style.minWidth).toBe("72px");
    // 卡 R2-03：32dp 按钮的命中区撑满 44dp 的条高，左右各 8dp。
    for (const id of ["console-git-pull", "console-git-push", "console-git-commit"]) {
      expect(buttonHitSlops.get(id)).toEqual({ top: 6, bottom: 6, left: 8, right: 8 });
    }
  });

  it("reports the back press from its own header", () => {
    setActions();
    const onBack = vi.fn();
    render(<ConsoleGitTab onBack={onBack} />);
    fireEvent.click(screen.getByTestId("console-more-back-git"));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("renders the real changes surface as a read-only tree", () => {
    setActions();
    render(<ConsoleGitTab onBack={noop} />);
    expect(screen.getByTestId("diff-tree-file-0")).toBeTruthy();
    expect(screen.getByTestId("diff-tree-file-1")).toBeTruthy();
    expect(screen.queryByTestId("commits-section")).toBeNull();
    expect(screen.queryByTestId("changes-options-menu")).toBeNull();
  });

  it("offers the diff options and the commits section when the capabilities allow it", () => {
    setActions();
    render(
      <ControlledChangesSurface
        serverId="host"
        workspaceId="ws"
        cwd="/work/thor"
        presentation="tree"
        activeWorkspaceSelection={SELECTION}
      />,
    );
    expect(screen.getByTestId("commits-section")).toBeTruthy();
    expect(screen.getByTestId("changes-options-menu")).toBeTruthy();
  });

  it("never opens a working diff or commit diff tab from the tree", () => {
    setActions();
    render(<ConsoleGitTab onBack={noop} />);
    fireEvent.click(screen.getByTestId("diff-tree-file-0"));
    expect(openTab).not.toHaveBeenCalled();
  });

  it("renders nothing to act on while the upper screen has no ready workspace", () => {
    setActions();
    unpublish?.();
    unpublish = null;
    render(<ConsoleGitTab onBack={noop} />);
    expect(screen.getByTestId("console-tab-content-git")).toBeTruthy();
    expect(screen.queryByTestId("console-git-commit")).toBeNull();
    expect(screen.queryByTestId("diff-tree-file-0")).toBeNull();
  });

  it("asks before committing, with repository, branch, remote, file count and the auto message", async () => {
    const { commit } = setActions();
    render(<ConsoleGitTab onBack={noop} />);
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

  it("asks a push with the count of commits it would send", async () => {
    setActions();
    render(<ConsoleGitTab onBack={noop} />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("console-git-push"));
    });
    expect(activeConfirm().input.bodyLines).toEqual([
      "thor · main → origin/main",
      "console.git.commitsToPush:2",
    ]);
  });

  it.each(["commit", "push", "pull"] as const)(
    "calls no handler when the %s confirmation is cancelled",
    async (id) => {
      const actions = setActions();
      render(<ConsoleGitTab onBack={noop} />);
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
      render(<ConsoleGitTab onBack={noop} />);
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

  it("does not run the action once the upper screen switched workspace while asking", async () => {
    const { commit } = setActions();
    render(<ConsoleGitTab onBack={noop} />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("console-git-commit"));
    });
    expect(activeConfirm().input.title).toBe("label-commit");
    await act(async () => {
      visibleWorkspaceStore.publish({
        selection: { serverId: "host", workspaceId: "ws-2" },
        ready: true,
      });
    });
    await act(async () => {
      settleBottomConfirm(activeConfirm().id, true);
    });
    expect(commit.handler).not.toHaveBeenCalled();
    expect(openTab).not.toHaveBeenCalled();
  });

  it("opens one confirmation however often a button is tapped while it is open", async () => {
    setActions();
    render(<ConsoleGitTab onBack={noop} />);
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
    render(<ConsoleGitTab onBack={noop} />);
    const button = screen.getByTestId("console-git-push") as HTMLButtonElement;
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(button.textContent).toContain("pending-push");
    await act(async () => {
      fireEvent.click(button);
    });
    expect(getBottomConfirmSnapshot().active).toBeNull();
    expect(push.handler).not.toHaveBeenCalled();
  });

  // Card R1-11: the policy keeps push enabled when nothing would be sent — its "没有可推送的提交"
  // case is a toast on tap — so the lower screen's button says it up front instead.
  it("disables push when the branch is level with its upstream", () => {
    state.aheadOfOrigin = 0;
    const { push } = setActions();
    render(<ConsoleGitTab onBack={noop} />);
    const button = screen.getByTestId("console-git-push") as HTMLButtonElement;
    expect(button.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(button);
    expect(getBottomConfirmSnapshot().active).toBeNull();
    expect(push.handler).not.toHaveBeenCalled();
  });

  it("keeps push enabled while the status has no upstream to compare with", () => {
    state.aheadOfOrigin = null;
    setActions();
    render(<ConsoleGitTab onBack={noop} />);
    expect(screen.getByTestId("console-git-push").getAttribute("aria-disabled")).toBeNull();
  });

  it("disables the commit button when the policy offers no commit", () => {
    state.gitActions = { primary: null, secondary: [action("pull"), action("push")], menu: [] };
    render(<ConsoleGitTab onBack={noop} />);
    expect(screen.getByTestId("console-git-commit").getAttribute("aria-disabled")).toBe("true");
  });

  // Gate A, fix3: the action row is built from the checkout status, which only a daemon push
  // refreshes, while the change list is subscription-fed. A repository changed by another client
  // left a stale "clean" status behind: the policy then had no commit action, the button rendered
  // disabled without a handler, and the tap silently did nothing at all.
  it("refreshes the checkout status when the tab opens", () => {
    setActions();
    render(<ConsoleGitTab onBack={noop} />);
    expect(invalidateCheckoutGitQueries).toHaveBeenCalledWith(expect.anything(), {
      serverId: "host",
      cwd: "/work/thor",
    });
    expect(invalidateCheckoutGitQueries).toHaveBeenCalledTimes(1);
  });

  it("asks for the status again when the list shows changes that the status calls clean", () => {
    setActions();
    state.statusDirty = false;
    const { rerender } = render(<ConsoleGitTab onBack={noop} />);
    expect(invalidateCheckoutGitQueries).toHaveBeenCalledTimes(2);
    // The status answers again and still says clean: the tab must not keep asking, or the effect
    // would loop on every refetch.
    state.files = [...state.files];
    rerender(<ConsoleGitTab onBack={noop} />);
    expect(invalidateCheckoutGitQueries).toHaveBeenCalledTimes(2);
  });
});
