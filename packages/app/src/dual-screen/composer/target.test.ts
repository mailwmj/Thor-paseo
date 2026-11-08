import { describe, expect, it } from "vitest";
import type { WorkspaceLayout } from "@/stores/workspace-layout-store";
import type { WorkspaceTab } from "@/workspace-tabs/model";
import { resolveBottomComposerTarget } from "./target";

function layout(focusedTab: WorkspaceTab): WorkspaceLayout {
  return {
    root: {
      kind: "pane",
      pane: {
        id: "main",
        tabIds: [focusedTab.tabId],
        focusedTabId: focusedTab.tabId,
        tabs: [focusedTab],
      },
    },
    focusedPaneId: "main",
  } as WorkspaceLayout;
}

function tab(target: WorkspaceTab["target"], state?: WorkspaceTab["state"]): WorkspaceTab {
  return { tabId: "tab-1", target, createdAt: 1, state };
}

describe("bottom composer target", () => {
  it("uses the focused agent", () => {
    expect(resolveBottomComposerTarget(layout(tab({ kind: "agent", agentId: "a" })))).toEqual({
      kind: "agent",
      tabId: "tab-1",
      agentId: "a",
    });
  });
  it("uses the focused draft", () => {
    const target = { kind: "draft", draftId: "d" } as const;
    expect(resolveBottomComposerTarget(layout(tab(target)))).toEqual({
      kind: "draft",
      tabId: "tab-1",
      target,
    });
  });
  it("uses the agent recorded on a browser preview", () => {
    expect(
      resolveBottomComposerTarget(
        layout(tab({ kind: "browser", browserId: "b" }, { bottomComposerAgentId: "a" })),
      ),
    ).toEqual({ kind: "agent", tabId: "tab-1", agentId: "a" });
  });
  it("does not infer a target for an unbound preview or terminal", () => {
    expect(
      resolveBottomComposerTarget(layout(tab({ kind: "browser", browserId: "b" }))),
    ).toBeNull();
    expect(
      resolveBottomComposerTarget(layout(tab({ kind: "terminal", terminalId: "t" }))),
    ).toBeNull();
    expect(resolveBottomComposerTarget(undefined)).toBeNull();
  });
});

it("uses the binding on a file, and never borrows another visible agent", () => {
  expect(
    resolveBottomComposerTarget(
      layout(tab({ kind: "file", path: "a.ts" }, { bottomComposerAgentId: "a" })),
    ),
  ).toEqual({ kind: "agent", tabId: "tab-1", agentId: "a" });
  expect(resolveBottomComposerTarget(layout(tab({ kind: "file", path: "a.ts" })))).toBeNull();
});

it("binds a new preview once while preserving its other state", async () => {
  const { bindPreviewToFocusedAgent } = await import("./target");
  const before = layout(tab({ kind: "agent", agentId: "a" }));
  expect(bindPreviewToFocusedAgent(before, { kind: "file", path: "a" }, { position: 4 })).toEqual({
    position: 4,
    bottomComposerAgentId: "a",
  });
  expect(
    bindPreviewToFocusedAgent(before, { kind: "terminal", terminalId: "t" }, undefined),
  ).toBeUndefined();
});

it("keeps the original binding when a file panel replaces its state", async () => {
  const { preservePreviewBinding } = await import("./target");
  const preview = tab({ kind: "file", path: "a" }, { bottomComposerAgentId: "a", position: 1 });
  expect(preservePreviewBinding(preview, { position: 2 })).toEqual({
    bottomComposerAgentId: "a",
    position: 2,
  });
});

it("records the focused agent when opening a file and keeps it on reveal", async () => {
  const { __setThorDualActiveForTest } = await import("@/dual-top-clean");
  const { createWorkspaceLayoutStore, collectAllTabs } =
    await import("@/stores/workspace-layout-store");
  const store = createWorkspaceLayoutStore();
  const workspaceKey = "host:workspace";
  __setThorDualActiveForTest(true);
  try {
    store
      .getState()
      .openTab({ workspaceKey, target: { kind: "agent", agentId: "a" }, intent: "reveal" });
    const file = store
      .getState()
      .openTab({ workspaceKey, target: { kind: "file", path: "a.ts" }, intent: "reveal" });
    store
      .getState()
      .openTab({ workspaceKey, target: { kind: "agent", agentId: "b" }, intent: "reveal" });
    store
      .getState()
      .openTab({ workspaceKey, target: { kind: "file", path: "a.ts" }, intent: "reveal" });
    const resultLayout = store.getState().layoutByWorkspace[workspaceKey]!;
    expect(collectAllTabs(resultLayout.root).find((entry) => entry.tabId === file)?.state).toEqual({
      bottomComposerAgentId: "a",
    });
    expect(resolveBottomComposerTarget(resultLayout)).toEqual({
      kind: "agent",
      tabId: file,
      agentId: "a",
    });
  } finally {
    __setThorDualActiveForTest(null);
  }
}, 30000);

it("keeps agent commands from replacing a focused preview", async () => {
  const { findComposerAgentTab } = await import("./target");
  const agent = tab({ kind: "agent", agentId: "a" });
  const preview = {
    ...tab({ kind: "file", path: "a" }, { bottomComposerAgentId: "a" }),
    tabId: "file",
  };
  const workspace = {
    root: {
      kind: "pane",
      pane: {
        id: "main",
        tabs: [agent, preview],
        tabIds: [agent.tabId, preview.tabId],
        focusedTabId: preview.tabId,
      },
    },
    focusedPaneId: "main",
  } as WorkspaceLayout;
  expect(findComposerAgentTab(workspace, "a")?.tabId).toBe(agent.tabId);
  expect(findComposerAgentTab(workspace, "missing")).toBeNull();
});
