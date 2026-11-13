import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: vi.fn(async () => null),
    setItem: vi.fn(async () => undefined),
    removeItem: vi.fn(async () => undefined),
  },
}));

vi.mock("expo-router", () => ({
  router: {
    push: vi.fn(),
    replace: vi.fn(),
  },
}));

import { __setThorDualActiveForTest } from "@/dual-top-clean";
import {
  collectAllTabs,
  findPaneById,
  findPaneContainingTab,
  selectExplorerSidebarPaneId,
  useWorkspaceLayoutStore,
} from "@/stores/workspace-layout-store";
import { resolveBottomComposerTarget } from "@/workspace-tabs/bottom-composer-target";
import { openWorkspaceTargetAtLocation } from "@/workspace-tabs/open-beside";

const WORKSPACE_KEY = "server-1:ws-files-dual";
const FILE_TARGET = { kind: "file", path: "docs/readme.md" } as const;

function layout() {
  const current = useWorkspaceLayoutStore.getState().layoutByWorkspace[WORKSPACE_KEY];
  if (!current) throw new Error("workspace layout missing");
  return current;
}

function explorerPaneId() {
  return selectExplorerSidebarPaneId(useWorkspaceLayoutStore.getState(), WORKSPACE_KEY);
}

function tabsForTarget(target: typeof FILE_TARGET) {
  return collectAllTabs(layout().root).filter(
    (tab) => tab.target.kind === "file" && tab.target.path === target.path,
  );
}

beforeEach(() => {
  __setThorDualActiveForTest(null);
  useWorkspaceLayoutStore.setState({
    layoutByWorkspace: {},
    explorerSidebarPaneIdByWorkspace: {},
    sidePaneIdByWorkspace: {},
    splitSizesByWorkspace: {},
    sheetsByWorkspace: {},
    // The Android top screen has no split panes; `split-panes` only exists on web.
    layoutMode: "single-pane",
  });
});

/** A workspace whose hidden Explorer already holds the file, focused on its agent tab. */
function seedHiddenExplorerWithFile() {
  useWorkspaceLayoutStore.getState().openTab({
    workspaceKey: WORKSPACE_KEY,
    target: { kind: "agent", agentId: "agent-1" },
    intent: "reveal",
  });
  const paneId = useWorkspaceLayoutStore.getState().showExplorerSidebar(WORKSPACE_KEY);
  if (!paneId) throw new Error("explorer pane missing");
  useWorkspaceLayoutStore.getState().openTab({
    workspaceKey: WORKSPACE_KEY,
    target: FILE_TARGET,
    intent: "reveal",
    placement: { mode: "pane", paneId },
  });
  useWorkspaceLayoutStore.getState().hideExplorerSidebar(WORKSPACE_KEY);
  // The lower screen's file page opens from the upper screen's focused agent tab.
  useWorkspaceLayoutStore
    .getState()
    .focusTab(
      WORKSPACE_KEY,
      collectAllTabs(layout().root).find((tab) => tab.target.kind === "agent")?.tabId ?? "",
    );
  expect(findPaneContainingTab(layout().root, tabsForTarget(FILE_TARGET)[0]!.tabId)?.hidden).toBe(
    true,
  );
}

describe("lower-screen file targets in dual-screen mode", () => {
  it("moves a file the hidden Explorer holds into the upper main pane", () => {
    seedHiddenExplorerWithFile();
    __setThorDualActiveForTest(true);

    const tabId = openWorkspaceTargetAtLocation({
      workspaceKey: WORKSPACE_KEY,
      target: FILE_TARGET,
      location: "main",
    });

    const [fileTab] = tabsForTarget(FILE_TARGET);
    expect(tabId).toBe(fileTab!.tabId);
    // One tab for one file, and it no longer sits in the Explorer pane.
    expect(tabsForTarget(FILE_TARGET)).toHaveLength(1);
    expect(findPaneContainingTab(layout().root, fileTab!.tabId)?.id).not.toBe(explorerPaneId());
    // It opened in the main area the user is looking at, and the Explorer is left as it was.
    expect(findPaneContainingTab(layout().root, fileTab!.tabId)?.id).toBe(layout().focusedPaneId);
    expect(findPaneById(layout().root, explorerPaneId())?.hidden).toBe(true);
  });

  it("binds the new preview tab to the agent the upper screen showed", () => {
    seedHiddenExplorerWithFile();
    __setThorDualActiveForTest(true);

    useWorkspaceLayoutStore.getState().hideExplorerSidebar(WORKSPACE_KEY);
    openWorkspaceTargetAtLocation({
      workspaceKey: WORKSPACE_KEY,
      target: { kind: "file", path: "docs/other.md" },
      location: "main",
    });

    const previewTab = collectAllTabs(layout().root).find(
      (tab) => tab.target.kind === "file" && tab.target.path === "docs/other.md",
    );
    expect(previewTab).toBeTruthy();
    // The preview is what the upper screen shows, and it takes its input to the bound agent.
    expect(resolveBottomComposerTarget(layout())).toEqual({
      kind: "agent",
      tabId: previewTab!.tabId,
      agentId: "agent-1",
    });
  });

  it("moves the file out of the Explorer in split-panes mode too", () => {
    useWorkspaceLayoutStore.getState().setLayoutMode("split-panes");
    seedHiddenExplorerWithFile();
    __setThorDualActiveForTest(true);

    openWorkspaceTargetAtLocation({
      workspaceKey: WORKSPACE_KEY,
      target: FILE_TARGET,
      location: "main",
    });

    const [fileTab] = tabsForTarget(FILE_TARGET);
    expect(tabsForTarget(FILE_TARGET)).toHaveLength(1);
    expect(findPaneContainingTab(layout().root, fileTab!.tabId)?.id).not.toBe(explorerPaneId());
    expect(findPaneById(layout().root, explorerPaneId())?.hidden).toBe(true);
  });

  it("leaves the explorer tab where it is when dual-screen mode is off", () => {
    seedHiddenExplorerWithFile();

    openWorkspaceTargetAtLocation({
      workspaceKey: WORKSPACE_KEY,
      target: FILE_TARGET,
      location: "main",
    });

    const [fileTab] = tabsForTarget(FILE_TARGET);
    expect(tabsForTarget(FILE_TARGET)).toHaveLength(1);
    expect(findPaneContainingTab(layout().root, fileTab!.tabId)?.id).toBe(explorerPaneId());
  });

  it("reuses the preview tab when the same file is tapped twice", () => {
    seedHiddenExplorerWithFile();
    __setThorDualActiveForTest(true);

    const first = openWorkspaceTargetAtLocation({
      workspaceKey: WORKSPACE_KEY,
      target: FILE_TARGET,
      location: "main",
    });
    const second = openWorkspaceTargetAtLocation({
      workspaceKey: WORKSPACE_KEY,
      target: FILE_TARGET,
      location: "main",
    });

    expect(second).toBe(first);
    expect(tabsForTarget(FILE_TARGET)).toHaveLength(1);
  });
});
