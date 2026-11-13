/** @vitest-environment jsdom */
import React from "react";
import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  routeSelection: { serverId: "host", workspaceId: "route-ws" },
  useActiveWorkspaceSelection: vi.fn(),
  archiveInput: null as null | { onArchiveStarted: () => void },
  redirect: vi.fn(),
}));

// The route read. The controller must never reach it; the wrapper must reach it once per render.
vi.mock("@/stores/navigation-active-workspace-store", () => ({
  useActiveWorkspaceSelection: () => mocks.useActiveWorkspaceSelection(),
}));
vi.mock("@/contexts/toast-context", () => ({
  useToast: () => ({ show: vi.fn(), error: vi.fn() }),
}));
vi.mock("@/git/use-status-query", () => ({
  useCheckoutStatusQuery: () => ({
    status: {
      isGit: true,
      cwd: "/work/thor",
      repoRoot: "/work/thor",
      currentBranch: "main",
      isDirty: true,
      baseRef: "main",
      hasRemote: true,
      aheadOfOrigin: 0,
      behindOfOrigin: 0,
      isPaseoOwnedWorktree: false,
      aheadBehind: null,
      remoteUrl: null,
      error: null,
    },
    isLoading: false,
  }),
}));
vi.mock("@/git/use-pr-status-query", () => ({
  useCheckoutPrStatusQuery: () => ({
    status: null,
    githubFeaturesEnabled: false,
    forge: "github",
  }),
}));
vi.mock("@/git/forge-icon", () => ({
  ForgeBrandIcon: () => null,
  getForgeBrandColorMapping: () => null,
}));
vi.mock("@/storage/validated-storage", () => ({ readValidatedString: async () => null }));
vi.mock("@/stores/session-store", () => ({
  useSessionStore: (selector: (state: unknown) => unknown) => selector({ sessions: {} }),
}));
vi.mock("@/workspace/use-workspace-archive", () => ({
  useWorkspaceArchive: (input: { onArchiveStarted: () => void }) => {
    mocks.archiveInput = input;
    return { archive: vi.fn() };
  },
}));
vi.mock("@/utils/sidebar-workspace-archive-redirect", () => ({
  redirectIfArchivingActiveWorkspace: (input: unknown) => mocks.redirect(input),
}));

import { useGitActions, useGitActionsController } from "./use-actions";

const icons = {
  commit: null,
  pull: null,
  push: null,
  pullAndPush: null,
  merge: null,
  mergeFromBase: null,
  archive: null,
} as unknown as Parameters<typeof useGitActions>[0]["icons"];

beforeEach(() => {
  vi.stubGlobal("React", React);
  mocks.useActiveWorkspaceSelection.mockReset();
  mocks.useActiveWorkspaceSelection.mockReturnValue(mocks.routeSelection);
  mocks.archiveInput = null;
  mocks.redirect.mockReset();
});

afterEach(() => cleanup());

describe("useGitActionsController", () => {
  it("builds the policy without reading the route", () => {
    const selection = { serverId: "host", workspaceId: "published-ws" };
    const { result } = renderHook(() =>
      useGitActionsController({
        serverId: "host",
        cwd: "/work/thor",
        icons,
        activeWorkspaceSelection: selection,
      }),
    );
    expect(mocks.useActiveWorkspaceSelection).not.toHaveBeenCalled();
    expect(result.current.isGit).toBe(true);
    expect(result.current.branchLabel).toBe("main");
    expect(result.current.gitActions.primary?.id).toBe("commit");
  });

  it("hands the selection it was given to the archive redirect", () => {
    const selection = { serverId: "host", workspaceId: "published-ws" };
    renderHook(() =>
      useGitActionsController({
        serverId: "host",
        cwd: "/work/thor",
        icons,
        activeWorkspaceSelection: selection,
      }),
    );
    mocks.archiveInput?.onArchiveStarted();
    expect(mocks.redirect).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceId: "published-ws",
        activeWorkspaceSelection: selection,
      }),
    );
  });

  it("works with no selection at all", () => {
    const { result } = renderHook(() =>
      useGitActionsController({
        serverId: "host",
        cwd: "/work/thor",
        icons,
        activeWorkspaceSelection: null,
      }),
    );
    expect(result.current.gitActions.primary?.id).toBe("commit");
    mocks.archiveInput?.onArchiveStarted();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });
});

describe("useGitActions", () => {
  it("still reads the route and drives the controller with it", () => {
    const { result } = renderHook(() =>
      useGitActions({ serverId: "host", cwd: "/work/thor", icons }),
    );
    expect(mocks.useActiveWorkspaceSelection).toHaveBeenCalledTimes(1);
    expect(result.current.gitActions.primary?.id).toBe("commit");
    mocks.archiveInput?.onArchiveStarted();
    expect(mocks.redirect).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceId: "route-ws",
        activeWorkspaceSelection: mocks.routeSelection,
      }),
    );
  });
});
