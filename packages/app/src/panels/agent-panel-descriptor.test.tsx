import { describe, expect, it } from "vitest";
import { buildAgentDescriptor, resolveAgentLabel } from "@/agent-presentation";
import { i18n } from "@/i18n/i18next";
import {
  buildDraftPanelDescriptor,
  formatDraftWorkspaceIdentity,
} from "@/panels/draft-panel-descriptor";
import type { WorkspaceDescriptor } from "@/stores/session-store";

function TestIcon() {
  return null;
}

describe("buildDraftPanelDescriptor", () => {
  it("uses the initial prompt title and running loader bucket during create", () => {
    const descriptor = buildDraftPanelDescriptor({
      isCreating: true,
      pendingPrompt: "Build the dashboard",
      icon: TestIcon,
    });

    expect(descriptor).toMatchObject({
      label: "Build the dashboard",
      subtitle: "Creating agent",
      titleState: "ready",
      statusBucket: "running",
    });
  });

  it("falls back to the draft title for empty create prompts", () => {
    const descriptor = buildDraftPanelDescriptor({
      isCreating: true,
      pendingPrompt: "   ",
      icon: TestIcon,
    });

    expect(descriptor.label).toBe("New Agent");
  });

  it("keeps ordinary draft tabs labeled as new agents", () => {
    const descriptor = buildDraftPanelDescriptor({ isCreating: false, icon: TestIcon });

    expect(descriptor).toMatchObject({
      label: "New Agent",
      subtitle: "New Agent",
      titleState: "ready",
      statusBucket: null,
    });
  });

  it("names the workspace a draft is created in", () => {
    // THOR(new-agent-draft): P2-UX D3 — the draft says where it will land.
    const descriptor = buildDraftPanelDescriptor({
      isCreating: false,
      icon: TestIcon,
      workspaceIdentity: "PaseoCore/main",
    });

    expect(descriptor).toMatchObject({
      label: "New Agent @ PaseoCore/main",
      subtitle: "New Agent @ PaseoCore/main",
      tooltip: "New Agent @ PaseoCore/main",
    });
  });

  it("ignores a blank workspace identity", () => {
    const descriptor = buildDraftPanelDescriptor({
      isCreating: false,
      icon: TestIcon,
      workspaceIdentity: "   ",
    });

    expect(descriptor.label).toBe("New Agent");
  });

  it("names a draft's workspace the way the sidebar names it", () => {
    function workspace(overrides: Partial<WorkspaceDescriptor>): WorkspaceDescriptor {
      return {
        id: "ws-1",
        projectId: "proj-1",
        projectDisplayName: "PaseoCore",
        projectRootPath: "/repo/p1",
        workspaceDirectory: "/repo/p1/feature-x",
        projectKind: "git",
        workspaceKind: "worktree",
        name: "feature-x",
        status: "done",
        statusEnteredAt: null,
        archivingAt: null,
        diffStat: null,
        scripts: [],
        createdAt: null,
        lastUserMessageAt: null,
        ...overrides,
      };
    }

    // THOR(new-agent-draft): project name first, then the workspace's own name.
    expect(formatDraftWorkspaceIdentity(workspace({}))).toBe("PaseoCore/feature-x");

    // A renamed project wins, exactly as in the sidebar row.
    expect(
      formatDraftWorkspaceIdentity(workspace({ projectCustomName: "Core", name: "main" })),
    ).toBe("Core/main");

    // THOR(ux-v2 R1-17): once git reports the checkout, that branch is what the agent lands on —
    // the workspace's name is the branch it was created from and can be out of date.
    expect(
      formatDraftWorkspaceIdentity(
        workspace({
          name: "feature-x",
          gitRuntime: {
            currentBranch: "main",
            remoteUrl: null,
            isPaseoOwnedWorktree: true,
            isDirty: false,
            aheadBehind: null,
            aheadOfOrigin: null,
            behindOfOrigin: null,
          },
        }),
      ),
    ).toBe("PaseoCore/main");
  });

  it("uses the active language for draft descriptor chrome", async () => {
    await i18n.changeLanguage("zh-CN");
    const idleDescriptor = buildDraftPanelDescriptor({
      isCreating: false,
      icon: TestIcon,
    });
    const creatingDescriptor = buildDraftPanelDescriptor({
      isCreating: true,
      pendingPrompt: "   ",
      icon: TestIcon,
    });

    expect(idleDescriptor).toMatchObject({
      label: "新建 Agent",
      subtitle: "新建 Agent",
    });
    expect(creatingDescriptor).toMatchObject({
      label: "新建 Agent",
      subtitle: "正在创建 Agent",
    });
    await i18n.changeLanguage("en");
  });
});

describe("shared agent descriptor", () => {
  function describeAgent(overrides: Partial<Parameters<typeof buildAgentDescriptor>[0]> = {}) {
    return buildAgentDescriptor({
      provider: "codex",
      title: "  Review checkout retries  ",
      status: "idle",
      pendingPermissionCount: 0,
      requiresAttention: false,
      attentionReason: null,
      isTurnActive: false,
      icon: TestIcon,
      ...overrides,
    });
  }

  it("keeps the normalized title and provider identity together", () => {
    expect(describeAgent()).toMatchObject({
      label: "Review checkout retries",
      subtitle: "Codex agent",
      icon: TestIcon,
      titleState: "ready",
      statusBucket: "done",
    });
  });

  it.each([null, "", "   ", "New Agent", " new agent "])(
    "leaves an untitled agent loading: %s",
    (title) => {
      expect(resolveAgentLabel(title)).toBeNull();
      expect(describeAgent({ title })).toMatchObject({ label: "", titleState: "loading" });
    },
  );

  it("shows an active turn as running before the lifecycle update arrives", () => {
    expect(describeAgent({ isTurnActive: true }).statusBucket).toBe("running");
  });

  it("shows background work as running without making the turn active", () => {
    expect(describeAgent({ backgroundWork: { count: 1 } })).toMatchObject({
      statusBucket: "running",
      subtitle: "Background work running",
    });
    expect(
      describeAgent({
        backgroundWork: { count: 1 },
        attentionReason: "error",
        requiresAttention: true,
      }).statusBucket,
    ).toBe("failed");
    expect(describeAgent({ backgroundWork: { count: 1 }, status: "error" }).statusBucket).toBe(
      "running",
    );
  });

  it("localizes the background work detail", async () => {
    await i18n.changeLanguage("zh-CN");
    expect(describeAgent({ backgroundWork: { count: 1 } }).subtitle).toBe("后台任务运行中");
    await i18n.changeLanguage("en");
  });

  it("surfaces pending permissions even while the turn is running", () => {
    expect(describeAgent({ isTurnActive: true, pendingPermissionCount: 1 }).statusBucket).toBe(
      "needs_input",
    );
  });

  it.each([
    ["finished", "attention"],
    ["error", "failed"],
    ["permission", "needs_input"],
  ] as const)("preserves %s attention", (attentionReason, statusBucket) => {
    expect(describeAgent({ requiresAttention: true, attentionReason }).statusBucket).toBe(
      statusBucket,
    );
  });
});
