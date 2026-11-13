import { describe, expect, it } from "vitest";
import type { WorkspaceLayout } from "@/stores/workspace-layout-store";
import type { WorkspaceTab } from "@/workspace-tabs/model";
import { resolveBottomComposerTarget } from "@/workspace-tabs/bottom-composer-target";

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
        layout(
          tab({ kind: "browser", browserId: "b" }, { __thorBottomComposer: { agentId: "a" } }),
        ),
      ),
    ).toEqual({ kind: "agent", tabId: "tab-1", agentId: "a" });
  });
  it("does not infer a target for an unbound preview, and sends a focused terminal to itself", () => {
    expect(
      resolveBottomComposerTarget(layout(tab({ kind: "browser", browserId: "b" }))),
    ).toBeNull();
    expect(resolveBottomComposerTarget(layout(tab({ kind: "terminal", terminalId: "t" })))).toEqual(
      { kind: "terminal", tabId: "tab-1", terminalId: "t" },
    );
    expect(resolveBottomComposerTarget(undefined)).toBeNull();
  });
});

it("uses the binding on a file, and never borrows another visible agent", () => {
  expect(
    resolveBottomComposerTarget(
      layout(tab({ kind: "file", path: "a.ts" }, { __thorBottomComposer: { agentId: "a" } })),
    ),
  ).toEqual({ kind: "agent", tabId: "tab-1", agentId: "a" });
  expect(resolveBottomComposerTarget(layout(tab({ kind: "file", path: "a.ts" })))).toBeNull();
});

it("binds a new preview once while preserving its other state", async () => {
  const { bindPreviewToFocusedAgent } = await import("@/workspace-tabs/bottom-composer-target");
  const before = layout(tab({ kind: "agent", agentId: "a" }));
  expect(bindPreviewToFocusedAgent(before, { kind: "file", path: "a" }, { position: 4 })).toEqual({
    __thorBottomComposer: { agentId: "a", value: { position: 4 } },
  });
  expect(
    bindPreviewToFocusedAgent(before, { kind: "terminal", terminalId: "t" }, undefined),
  ).toBeUndefined();
});

it("keeps the original binding when a file panel replaces its state", async () => {
  const { preservePreviewBinding } = await import("@/workspace-tabs/bottom-composer-target");
  const preview = tab(
    { kind: "file", path: "a" },
    { __thorBottomComposer: { agentId: "a", value: { position: 1 } } },
  );
  expect(preservePreviewBinding(preview, { position: 2 })).toEqual({
    __thorBottomComposer: { agentId: "a", value: { position: 2 } },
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
    const originalAgentTab = collectAllTabs(
      store.getState().layoutByWorkspace[workspaceKey]!.root,
    ).find((entry) => entry.target.kind === "agent")!;
    const browser = store
      .getState()
      .replaceTab(workspaceKey, originalAgentTab.tabId, { kind: "browser", browserId: "browser" });
    expect(
      collectAllTabs(store.getState().layoutByWorkspace[workspaceKey]!.root).find(
        (entry) => entry.tabId === browser,
      )?.state,
    ).toEqual({ __thorBottomComposer: { agentId: "a" } });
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
      __thorBottomComposer: { agentId: "a" },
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
  const { findComposerAgentTab } = await import("@/workspace-tabs/bottom-composer-target");
  const agent = tab({ kind: "agent", agentId: "a" });
  const preview = {
    ...tab({ kind: "file", path: "a" }, { __thorBottomComposer: { agentId: "a" } }),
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

it("preserves arbitrary file state while exposing the original value to its panel", async () => {
  const { bindPreviewToFocusedAgent, preservePreviewBinding, unwrapPreviewState } =
    await import("@/workspace-tabs/bottom-composer-target");
  const before = layout(tab({ kind: "agent", agentId: "a" }));
  const previewTarget = { kind: "file", path: "a" } as const;
  const initial = bindPreviewToFocusedAgent(before, previewTarget, ["cursor", 4]);
  expect(unwrapPreviewState(previewTarget, initial)).toEqual(["cursor", 4]);
  const updated = preservePreviewBinding(tab(previewTarget, initial), "changed");
  expect(unwrapPreviewState(previewTarget, updated)).toBe("changed");
  expect(resolveBottomComposerTarget(layout(tab(previewTarget, updated)))).toEqual({
    kind: "agent",
    tabId: "tab-1",
    agentId: "a",
  });
});

it("binds a preview opened without a focused agent to the workspace's latest one", async () => {
  const { bindPreviewToFocusedAgent } = await import("@/workspace-tabs/bottom-composer-target");
  const terminalFocused = layout(tab({ kind: "terminal", terminalId: "t" }));
  const file = { kind: "file", path: "a.ts" } as const;

  // The upper screen shows a terminal, so the workspace's latest agent answers for the preview.
  expect(bindPreviewToFocusedAgent(terminalFocused, file, undefined, "latest")).toEqual({
    __thorBottomComposer: { agentId: "latest" },
  });
  // A focused agent still wins, and a workspace with no agent leaves the preview unbound.
  expect(
    bindPreviewToFocusedAgent(
      layout(tab({ kind: "agent", agentId: "a" })),
      file,
      undefined,
      "latest",
    ),
  ).toEqual({ __thorBottomComposer: { agentId: "a" } });
  expect(bindPreviewToFocusedAgent(terminalFocused, file, undefined, null)).toBeUndefined();
});

// R2 session R hit this on the device: the lower editor kept the terminal's key bar after the last
// terminal tab closed, and only came back when an upper tab was switched. The target is derived from
// the focused tab, so closing the terminal has to hand the editor back in the same render.
it("closing the last terminal tab hands the lower editor back to an agent", async () => {
  const { __setThorDualActiveForTest } = await import("@/dual-top-clean");
  const { createWorkspaceLayoutStore } = await import("@/stores/workspace-layout-store");
  const store = createWorkspaceLayoutStore();
  const workspaceKey = "host:workspace";
  __setThorDualActiveForTest(true);
  try {
    store
      .getState()
      .openTab({ workspaceKey, target: { kind: "agent", agentId: "a" }, intent: "reveal" });
    const terminal = store.getState().openTab({
      workspaceKey,
      target: { kind: "terminal", terminalId: "t" },
      intent: "reveal",
    });
    if (!terminal) throw new Error("the terminal tab did not open");
    expect(resolveBottomComposerTarget(store.getState().layoutByWorkspace[workspaceKey])).toEqual({
      kind: "terminal",
      tabId: terminal,
      terminalId: "t",
    });

    store.getState().closeTab(workspaceKey, terminal);

    const target = resolveBottomComposerTarget(store.getState().layoutByWorkspace[workspaceKey]);
    expect(target?.kind).toBe("agent");
  } finally {
    __setThorDualActiveForTest(null);
  }
}, 30000);

it("closing the focused draft tab lands on real content, not the neighbouring draft", async () => {
  const { __setThorDualActiveForTest } = await import("@/dual-top-clean");
  const { createWorkspaceLayoutStore, collectAllTabs, findPaneById } =
    await import("@/stores/workspace-layout-store");
  const store = createWorkspaceLayoutStore();
  const workspaceKey = "host:workspace";
  __setThorDualActiveForTest(true);
  try {
    const open = (kind: "agent" | "draft", id: string) =>
      store.getState().openTab({
        workspaceKey,
        target: kind === "agent" ? { kind, agentId: id } : { kind, draftId: id },
        intent: "reveal",
      });
    open("agent", "a");
    open("draft", "draft-b");
    const closing = open("draft", "draft-c");
    if (!closing) throw new Error("the draft tab did not open");

    store.getState().closeTab(workspaceKey, closing);

    const layoutAfter = store.getState().layoutByWorkspace[workspaceKey]!;
    const focusedTabId =
      findPaneById(layoutAfter.root, layoutAfter.focusedPaneId)?.focusedTabId ?? null;
    const focusedTab = collectAllTabs(layoutAfter.root).find(
      (entry) => entry.tabId === focusedTabId,
    );
    expect(focusedTab?.target).toEqual({ kind: "agent", agentId: "a" });
    expect(resolveBottomComposerTarget(layoutAfter)).toEqual({
      kind: "agent",
      tabId: focusedTabId,
      agentId: "a",
    });
  } finally {
    __setThorDualActiveForTest(null);
  }
}, 30000);
