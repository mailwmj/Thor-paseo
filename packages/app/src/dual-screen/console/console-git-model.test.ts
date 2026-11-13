import { describe, expect, it, vi } from "vitest";
import type { GitAction, GitActions } from "@/git/policy";
import {
  CONSOLE_GIT_ACTION_IDS,
  buildGitConfirmInput,
  findGitAction,
  resolveCommitsAhead,
  resolveRemoteLabel,
  resolveRepoName,
  runConfirmedGitAction,
  type ConsoleGitActionId,
} from "./console-git-model";

function action(id: GitAction["id"], overrides: Partial<GitAction> = {}): GitAction {
  return {
    id,
    label: id,
    pendingLabel: `${id}...`,
    successLabel: `${id} done`,
    disabled: false,
    status: "idle",
    startsGroup: false,
    handler: vi.fn(),
    ...overrides,
  };
}

const labels = {
  filesChanged: (count: number) => `${count} files changed`,
  commitMessageAuto: "auto message",
  commitsToPush: (count: number) => `${count} commits`,
};
const confirmTarget = {
  repoName: "thor",
  branch: "main",
  remote: "origin/main",
  fileCount: 3,
  commitsAhead: 2,
};

describe("findGitAction", () => {
  it("finds an action whether the policy made it primary or secondary", () => {
    const commit = action("commit");
    const push = action("push");
    const gitActions: GitActions = { primary: commit, secondary: [action("pull"), push], menu: [] };
    expect(findGitAction(gitActions, "commit")).toBe(commit);
    expect(findGitAction(gitActions, "push")).toBe(push);
  });

  it("returns null when the policy does not list the action", () => {
    const gitActions: GitActions = { primary: null, secondary: [action("pull")], menu: [] };
    expect(findGitAction(gitActions, "commit")).toBeNull();
  });
});

describe("buildGitConfirmInput", () => {
  it("shows repository, branch and remote, the file count and the auto message for a commit", () => {
    const input = buildGitConfirmInput({
      actionId: "commit",
      actionLabel: "Commit",
      target: confirmTarget,
      labels,
    });
    expect(input.title).toBe("Commit");
    expect(input.confirmLabel).toBe("Commit");
    expect(input.message).toBe("thor · main → origin/main\n3 files changed\nauto message");
  });

  it("leaves the file count out until the diff has loaded", () => {
    const input = buildGitConfirmInput({
      actionId: "commit",
      actionLabel: "Commit",
      target: { ...confirmTarget, fileCount: null },
      labels,
    });
    expect(input.message).toBe("thor · main → origin/main\nauto message");
  });

  it("adds the commit count to a push and leaves a pull with only its target", () => {
    const push = buildGitConfirmInput({
      actionId: "push",
      actionLabel: "push",
      target: confirmTarget,
      labels,
    });
    expect(push.message).toBe("thor · main → origin/main\n2 commits");

    const pull = buildGitConfirmInput({
      actionId: "pull",
      actionLabel: "pull",
      target: confirmTarget,
      labels,
    });
    expect(pull.message).toBe("thor · main → origin/main");
  });

  it("leaves the commit count out of a push when the status does not say", () => {
    const push = buildGitConfirmInput({
      actionId: "push",
      actionLabel: "push",
      target: { ...confirmTarget, commitsAhead: null },
      labels,
    });
    expect(push.message).toBe("thor · main → origin/main");
  });

  it("hands the sheet the same text as rows, subject first", () => {
    const commit = buildGitConfirmInput({
      actionId: "commit",
      actionLabel: "Commit",
      target: confirmTarget,
      labels,
    });
    expect(commit.bodyLines).toEqual([
      "thor · main → origin/main",
      "3 files changed",
      "auto message",
    ]);
    expect(commit.bodyLines.join("\n")).toBe(commit.message);
  });

  it("drops the arrow when the branch has no remote upstream", () => {
    const input = buildGitConfirmInput({
      actionId: "push",
      actionLabel: "Push",
      target: { ...confirmTarget, remote: null },
      labels,
    });
    expect(input.bodyLines[0]).toBe("thor · main");
  });
});

describe("resolveCommitsAhead", () => {
  it("takes how far the branch is ahead of its upstream", () => {
    expect(resolveCommitsAhead({ aheadOfOrigin: 2, aheadBehind: { ahead: 5 } })).toBe(2);
  });

  it("falls back to the base comparison when the status has no upstream", () => {
    expect(resolveCommitsAhead({ aheadOfOrigin: null, aheadBehind: { ahead: 3 } })).toBe(3);
  });

  it("says nothing when the status says nothing", () => {
    expect(resolveCommitsAhead(null)).toBeNull();
    expect(resolveCommitsAhead({})).toBeNull();
  });
});

describe("repository and remote labels", () => {
  it("uses the last segment of the repository root", () => {
    expect(resolveRepoName("/home/mir/Documents/Thor-paseo", "/x/y")).toBe("Thor-paseo");
    expect(resolveRepoName(null, "/work/tree/")).toBe("tree");
  });

  it("strips refs/remotes and ignores local upstreams", () => {
    expect(resolveRemoteLabel("refs/remotes/origin/main")).toBe("origin/main");
    expect(resolveRemoteLabel("refs/heads/main")).toBeNull();
    expect(resolveRemoteLabel(null)).toBeNull();
  });
});

describe("runConfirmedGitAction", () => {
  function setup(id: ConsoleGitActionId, overrides: Partial<GitAction> = {}) {
    const current = action(id, overrides);
    const confirm = vi.fn(async () => true);
    const run = vi.fn((toRun: GitAction) => toRun.handler());
    const guard = { current: false };
    const start = () => runConfirmedGitAction({ getAction: () => current, confirm, run, guard });
    return { current, confirm, run, guard, start };
  }

  it.each(CONSOLE_GIT_ACTION_IDS)("calls no handler when %s is declined", async (id) => {
    const { current, confirm, run, start } = setup(id);
    confirm.mockResolvedValue(false);
    await start();
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(run).not.toHaveBeenCalled();
    expect(current.handler).not.toHaveBeenCalled();
  });

  it.each(CONSOLE_GIT_ACTION_IDS)("calls the %s handler once after a confirmation", async (id) => {
    const { current, confirm, start } = setup(id);
    await start();
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(current.handler).toHaveBeenCalledTimes(1);
  });

  it("does not ask for an action that is pending or disabled", async () => {
    const { current, confirm, start } = setup("push", { disabled: true, status: "pending" });
    await start();
    expect(confirm).not.toHaveBeenCalled();
    expect(current.handler).not.toHaveBeenCalled();
  });

  it("does not ask for an action the policy no longer lists", async () => {
    const confirm = vi.fn(async () => true);
    const run = vi.fn();
    await runConfirmedGitAction({
      getAction: () => null,
      confirm,
      run,
      guard: { current: false },
    });
    expect(confirm).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it("ignores a second tap while the first confirmation is open", async () => {
    const { current, confirm, start, guard } = setup("commit");
    let answer: (confirmed: boolean) => void = () => {};
    confirm.mockImplementation(() => new Promise<boolean>((resolve) => (answer = resolve)));
    const first = start();
    await start();
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(guard.current).toBe(true);
    answer(true);
    await first;
    expect(current.handler).toHaveBeenCalledTimes(1);
    expect(guard.current).toBe(false);
  });

  it("releases the guard after a decline so the next tap asks again", async () => {
    const { confirm, start } = setup("pull");
    confirm.mockResolvedValueOnce(false);
    await start();
    await start();
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it("does not write if the action became pending while the question was open", async () => {
    let current = action("commit");
    const run = vi.fn();
    await runConfirmedGitAction({
      getAction: () => current,
      confirm: async () => {
        current = action("commit", { disabled: true, status: "pending" });
        return true;
      },
      run,
      guard: { current: false },
    });
    expect(run).not.toHaveBeenCalled();
  });

  it("shows the unavailable message without asking", async () => {
    const { confirm, run, start } = setup("pull", { unavailableMessage: "Up to date" });
    await start();
    expect(confirm).not.toHaveBeenCalled();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("cancels execution if the upper-screen workspace drifts during confirmation", async () => {
    const current = action("commit");
    let scope = { serverId: "server-1", workspaceId: "ws-1", cwd: "/repo" };
    const confirm = vi.fn(async () => {
      scope = { serverId: "server-2", workspaceId: "ws-2", cwd: "/other" };
      return true;
    });
    const run = vi.fn();
    const guard = { current: false };
    const clickedScope = { serverId: "server-1", workspaceId: "ws-1", cwd: "/repo" };

    await runConfirmedGitAction({
      scope: clickedScope,
      action: current,
      getCurrentScope: () => scope,
      getAction: () => current,
      confirm,
      run,
      guard,
    });

    expect(confirm).toHaveBeenCalledTimes(1);
    expect(run).not.toHaveBeenCalled();
    expect(guard.current).toBe(false);
  });

  it("cancels execution if the workspace directory changed during confirmation", async () => {
    const current = action("push");
    const confirm = vi.fn(async () => true);
    const run = vi.fn();

    await runConfirmedGitAction({
      scope: { serverId: "server-1", workspaceId: "ws-1", cwd: "/repo" },
      action: current,
      getCurrentScope: () => ({ serverId: "server-1", workspaceId: "ws-1", cwd: "/elsewhere" }),
      getAction: () => current,
      confirm,
      run,
      guard: { current: false },
    });

    expect(run).not.toHaveBeenCalled();
  });

  it("executes when the upper-screen scope remains consistent after confirmation", async () => {
    const current = action("commit");
    const confirm = vi.fn(async () => true);
    const run = vi.fn();
    const guard = { current: false };
    const scope = { serverId: "server-1", workspaceId: "ws-1", cwd: "/repo" };

    await runConfirmedGitAction({
      scope,
      action: current,
      getCurrentScope: () => scope,
      getAction: () => current,
      confirm,
      run,
      guard,
    });

    expect(confirm).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
