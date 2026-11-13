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

import { useDualScreenStore } from "@/dual-screen/dual-screen-store";
import { usePanelStore } from "@/stores/panel-store";
import {
  collectAllTabs,
  selectExplorerSidebarPaneId,
  useWorkspaceLayoutStore,
} from "@/stores/workspace-layout-store";
import {
  isExplorerSidebarOpen,
  openExplorerSidebarView,
  showExplorerSidebar,
  toggleExplorerSidebar,
} from "@/workspace-tabs/explorer-sidebar";
import {
  autoOpenWorkspacePullRequest,
  openWorkspacePullRequest,
} from "@/workspace-tabs/open-supporting-view";
import { createPluginNavigation } from "@/plugins/navigation";
import {
  __setThorDualActiveForTest,
  getIsThorDualActive,
  resolveThorCleanExplorerIsOpen,
  resolveThorCleanExplorerVisible,
  resolveThorCleanFocusModeEnabled,
  resolveThorCleanGestureEnabled,
  resolveThorCleanShowScreenHeader,
  resolveThorCleanTopInset,
  resolveThorCleanSidebarControlsEnabled,
  resolveThorCleanSidebarMount,
  resolveThorCleanSidebarPresentation,
  shouldPreventSidebarToggle,
  useIsThorDualActive,
} from "@/dual-top-clean";

const WORKSPACE_KEY = "server-1:ws-clean-test";

function extractTabIds(root: Parameters<typeof collectAllTabs>[0]): string[] {
  const tabs = collectAllTabs(root);
  const ids: string[] = [];
  for (const tab of tabs) {
    ids.push(tab.tabId);
  }
  return ids;
}

beforeEach(() => {
  __setThorDualActiveForTest(null);
  useDualScreenStore.getState().reset();
  useWorkspaceLayoutStore.setState({
    layoutByWorkspace: {},
    explorerSidebarPaneIdByWorkspace: {},
    sidePaneIdByWorkspace: {},
    splitSizesByWorkspace: {},
  });
  usePanelStore.setState({
    desktop: {
      agentListOpen: true,
      focusModeEnabled: false,
    },
    mobilePanel: { target: "agent", revision: 0 },
  });
});

describe("P2-04 Thor clean overrides depend strictly on isDualActive", () => {
  it("when isDualActive is false, preserves standard values unconditionally", () => {
    expect(
      resolveThorCleanSidebarPresentation({
        isDualActive: false,
        standardPresentation: "dock",
      }),
    ).toBe("dock");

    expect(
      resolveThorCleanSidebarPresentation({
        isDualActive: false,
        standardPresentation: "overlay",
      }),
    ).toBe("overlay");

    expect(
      resolveThorCleanSidebarMount({
        isDualActive: false,
        mounted: true,
      }),
    ).toBe(true);

    expect(
      resolveThorCleanSidebarControlsEnabled({
        isDualActive: false,
        controlsEnabled: true,
      }),
    ).toBe(true);

    expect(
      resolveThorCleanGestureEnabled({
        isDualActive: false,
        gestureEnabled: true,
      }),
    ).toBe(true);

    expect(
      resolveThorCleanShowScreenHeader({
        isDualActive: false,
        standardShowHeader: true,
      }),
    ).toBe(true);

    expect(
      resolveThorCleanExplorerIsOpen({
        isDualActive: false,
        standardIsOpen: true,
      }),
    ).toBe(true);

    expect(
      resolveThorCleanExplorerVisible({
        isDualActive: false,
        explorerShowing: true,
      }),
    ).toBe(true);

    expect(
      resolveThorCleanFocusModeEnabled({
        isDualActive: false,
        focusModeEnabled: true,
      }),
    ).toBe(true);

    expect(
      resolveThorCleanTopInset({
        isDualActive: false,
        topInset: 24,
      }),
    ).toBe(0);

    expect(shouldPreventSidebarToggle(false)).toBe(false);
  });

  it("when isDualActive is true, overrides left sidebar, explorer, header, and exit-focus", () => {
    expect(
      resolveThorCleanSidebarPresentation({
        isDualActive: true,
        standardPresentation: "dock",
      }),
    ).toBe("hidden");

    expect(
      resolveThorCleanSidebarPresentation({
        isDualActive: true,
        standardPresentation: "overlay",
      }),
    ).toBe("hidden");

    expect(
      resolveThorCleanSidebarMount({
        isDualActive: true,
        mounted: true,
      }),
    ).toBe(false);

    expect(
      resolveThorCleanSidebarControlsEnabled({
        isDualActive: true,
        controlsEnabled: true,
      }),
    ).toBe(false);

    expect(
      resolveThorCleanGestureEnabled({
        isDualActive: true,
        gestureEnabled: true,
      }),
    ).toBe(false);

    expect(
      resolveThorCleanShowScreenHeader({
        isDualActive: true,
        standardShowHeader: true,
      }),
    ).toBe(false);

    expect(
      resolveThorCleanExplorerIsOpen({
        isDualActive: true,
        standardIsOpen: true,
      }),
    ).toBe(false);

    expect(
      resolveThorCleanExplorerVisible({
        isDualActive: true,
        explorerShowing: true,
      }),
    ).toBe(false);

    expect(
      resolveThorCleanFocusModeEnabled({
        isDualActive: true,
        focusModeEnabled: true,
      }),
    ).toBe(false);

    expect(
      resolveThorCleanTopInset({
        isDualActive: true,
        topInset: 24,
      }),
    ).toBe(24);

    expect(shouldPreventSidebarToggle(true)).toBe(true);
  });
});

describe("P2-04 Thor clean fallback to single screen restores user preferences", () => {
  it("transitions from single-screen to dual-screen and back to single-screen smoothly", () => {
    const initialPreferences = {
      presentation: "dock" as const,
      sidebarMounted: true,
      sidebarControls: true,
      gestureEnabled: true,
      showHeader: true,
      explorerOpen: true,
      userFocusMode: false,
    };

    // 1. Single screen: standard layout
    let isDualActive = false;
    expect(
      resolveThorCleanSidebarPresentation({
        isDualActive,
        standardPresentation: initialPreferences.presentation,
      }),
    ).toBe("dock");
    expect(
      resolveThorCleanExplorerIsOpen({
        isDualActive,
        standardIsOpen: initialPreferences.explorerOpen,
      }),
    ).toBe(true);
    expect(
      resolveThorCleanShowScreenHeader({
        isDualActive,
        standardShowHeader: initialPreferences.showHeader,
      }),
    ).toBe(true);
    expect(
      resolveThorCleanTopInset({
        isDualActive,
        topInset: 24,
      }),
    ).toBe(0);

    // 2. Dual screen active: overrides applied
    isDualActive = true;
    expect(
      resolveThorCleanSidebarPresentation({
        isDualActive,
        standardPresentation: initialPreferences.presentation,
      }),
    ).toBe("hidden");
    expect(
      resolveThorCleanExplorerIsOpen({
        isDualActive,
        standardIsOpen: initialPreferences.explorerOpen,
      }),
    ).toBe(false);
    expect(
      resolveThorCleanShowScreenHeader({
        isDualActive,
        standardShowHeader: initialPreferences.showHeader,
      }),
    ).toBe(false);
    expect(
      resolveThorCleanTopInset({
        isDualActive,
        topInset: 24,
      }),
    ).toBe(24);

    // 3. Dual screen deactivated (back to single screen): preferences restored
    isDualActive = false;
    expect(
      resolveThorCleanSidebarPresentation({
        isDualActive,
        standardPresentation: initialPreferences.presentation,
      }),
    ).toBe("dock");
    expect(
      resolveThorCleanExplorerIsOpen({
        isDualActive,
        standardIsOpen: initialPreferences.explorerOpen,
      }),
    ).toBe(true);
    expect(
      resolveThorCleanShowScreenHeader({
        isDualActive,
        standardShowHeader: initialPreferences.showHeader,
      }),
    ).toBe(true);
    expect(
      resolveThorCleanTopInset({
        isDualActive,
        topInset: 24,
      }),
    ).toBe(0);
  });
});

describe("P2-04 Dock and Explorer remain open across dual-screen roundtrip", () => {
  it("does not mutate stores during dual screen, preserving user dock and explorer states", () => {
    usePanelStore.setState({
      desktop: {
        agentListOpen: true,
        focusModeEnabled: false,
      },
    });

    const explorerPaneId = showExplorerSidebar({
      isCompact: false,
      workspaceKey: WORKSPACE_KEY,
    });
    expect(explorerPaneId).toBeTruthy();

    expect(usePanelStore.getState().desktop.agentListOpen).toBe(true);
    expect(isExplorerSidebarOpen({ isCompact: false, workspaceKey: WORKSPACE_KEY })).toBe(true);

    const isDualActive = true;

    const effectiveSidebarPresentation = resolveThorCleanSidebarPresentation({
      isDualActive,
      standardPresentation: "dock",
    });
    const effectiveExplorerOpen = resolveThorCleanExplorerIsOpen({
      isDualActive,
      standardIsOpen: isExplorerSidebarOpen({
        isCompact: false,
        workspaceKey: WORKSPACE_KEY,
      }),
    });

    expect(effectiveSidebarPresentation).toBe("hidden");
    expect(effectiveExplorerOpen).toBe(false);

    const toggleBlocked = shouldPreventSidebarToggle(isDualActive);
    expect(toggleBlocked).toBe(true);
    if (!toggleBlocked) {
      usePanelStore.getState().closeDesktopAgentList();
    }

    expect(usePanelStore.getState().desktop.agentListOpen).toBe(true);
    expect(isExplorerSidebarOpen({ isCompact: false, workspaceKey: WORKSPACE_KEY })).toBe(true);

    const isDualActiveAfter = false;
    const restoredSidebarPresentation = resolveThorCleanSidebarPresentation({
      isDualActive: isDualActiveAfter,
      standardPresentation: usePanelStore.getState().desktop.agentListOpen ? "dock" : "overlay",
    });
    const restoredExplorerOpen = resolveThorCleanExplorerIsOpen({
      isDualActive: isDualActiveAfter,
      standardIsOpen: isExplorerSidebarOpen({
        isCompact: false,
        workspaceKey: WORKSPACE_KEY,
      }),
    });

    expect(restoredSidebarPresentation).toBe("dock");
    expect(restoredExplorerOpen).toBe(true);
    expect(usePanelStore.getState().desktop.agentListOpen).toBe(true);
  });
});

describe("P2-04 Tab count and descriptors are preserved through dual screen", () => {
  it("preserves all tabs in both main pane and explorer pane through dual-screen transitions", () => {
    const store = useWorkspaceLayoutStore.getState();

    const explorerPaneId = store.showExplorerSidebar(WORKSPACE_KEY);
    expect(explorerPaneId).toBeTruthy();

    store.openTab({
      workspaceKey: WORKSPACE_KEY,
      target: { kind: "files" },
      intent: "reveal",
      placement: { mode: "pane", paneId: explorerPaneId! },
    });
    store.openTab({
      workspaceKey: WORKSPACE_KEY,
      target: { kind: "changes_tree" },
      intent: "reveal",
      placement: { mode: "pane", paneId: explorerPaneId! },
    });

    const currentLayout = useWorkspaceLayoutStore.getState().layoutByWorkspace[WORKSPACE_KEY]!;
    const mainPaneId = currentLayout.focusedPaneId;
    expect(mainPaneId).toBeTruthy();

    store.openTab({
      workspaceKey: WORKSPACE_KEY,
      target: { kind: "agent", agentId: "agent-1" },
      intent: "reveal",
      placement: { mode: "pane", paneId: mainPaneId! },
    });
    store.openTab({
      workspaceKey: WORKSPACE_KEY,
      target: { kind: "terminal", terminalId: "term-1" },
      intent: "reveal",
      placement: { mode: "pane", paneId: mainPaneId! },
    });

    const rootBefore = useWorkspaceLayoutStore.getState().layoutByWorkspace[WORKSPACE_KEY]!.root;
    const allTabIdsBefore = extractTabIds(rootBefore);
    expect(allTabIdsBefore.length).toBeGreaterThanOrEqual(4);

    const isDualActive = true;
    const effectiveExplorerOpen = resolveThorCleanExplorerIsOpen({
      isDualActive,
      standardIsOpen: isExplorerSidebarOpen({
        isCompact: false,
        workspaceKey: WORKSPACE_KEY,
      }),
    });
    expect(effectiveExplorerOpen).toBe(false);

    const rootDuring = useWorkspaceLayoutStore.getState().layoutByWorkspace[WORKSPACE_KEY]!.root;
    const allTabIdsDuring = extractTabIds(rootDuring);
    expect(allTabIdsDuring.length).toBe(allTabIdsBefore.length);
    expect(allTabIdsDuring).toEqual(allTabIdsBefore);

    const explorerPaneStored = selectExplorerSidebarPaneId(
      useWorkspaceLayoutStore.getState(),
      WORKSPACE_KEY,
    );
    expect(explorerPaneStored).toBe(explorerPaneId);

    const isDualActiveAfter = false;
    const effectiveExplorerOpenAfter = resolveThorCleanExplorerIsOpen({
      isDualActive: isDualActiveAfter,
      standardIsOpen: isExplorerSidebarOpen({
        isCompact: false,
        workspaceKey: WORKSPACE_KEY,
      }),
    });
    expect(effectiveExplorerOpenAfter).toBe(true);

    const rootAfter = useWorkspaceLayoutStore.getState().layoutByWorkspace[WORKSPACE_KEY]!.root;
    const allTabIdsAfter = extractTabIds(rootAfter);
    expect(allTabIdsAfter.length).toBe(allTabIdsBefore.length);
    expect(allTabIdsAfter).toEqual(allTabIdsBefore);
  });
});

describe("P2-04 Explorer sidebar choke points block layout store mutation during dual screen", () => {
  it("blocks open, show, and toggle from writing to workspace-layout store when dual active, and restores normal behavior in single screen", () => {
    // 1. Establish an active workspace with NO explorer sidebar open.
    const store = useWorkspaceLayoutStore.getState();
    store.openTab({
      workspaceKey: WORKSPACE_KEY,
      target: { kind: "agent", agentId: "main-agent" },
      intent: "reveal",
    });
    expect(isExplorerSidebarOpen({ isCompact: false, workspaceKey: WORKSPACE_KEY })).toBe(false);
    expect(store.explorerSidebarPaneIdByWorkspace[WORKSPACE_KEY]).toBeUndefined();

    // 2. Activate Thor dual screen mode.
    __setThorDualActiveForTest(true);
    expect(getIsThorDualActive()).toBe(true);
    expect(shouldPreventSidebarToggle(getIsThorDualActive())).toBe(true);

    // 3. Attempt to reveal explorer via openExplorerSidebarView (simulates agent-stream inline click, diff capsule, etc.).
    openExplorerSidebarView({
      isCompact: false,
      workspaceKey: WORKSPACE_KEY,
      view: "files",
    });
    // Verify store was NOT touched.
    expect(
      useWorkspaceLayoutStore.getState().explorerSidebarPaneIdByWorkspace[WORKSPACE_KEY],
    ).toBeUndefined();
    expect(isExplorerSidebarOpen({ isCompact: false, workspaceKey: WORKSPACE_KEY })).toBe(false);

    // 4. Attempt to show explorer via showExplorerSidebar.
    const showResult = showExplorerSidebar({
      isCompact: false,
      workspaceKey: WORKSPACE_KEY,
    });
    expect(showResult).toBeNull();
    expect(
      useWorkspaceLayoutStore.getState().explorerSidebarPaneIdByWorkspace[WORKSPACE_KEY],
    ).toBeUndefined();
    expect(isExplorerSidebarOpen({ isCompact: false, workspaceKey: WORKSPACE_KEY })).toBe(false);

    // 5. Attempt to toggle explorer via toggleExplorerSidebar.
    toggleExplorerSidebar({
      isCompact: false,
      workspaceKey: WORKSPACE_KEY,
    });
    expect(
      useWorkspaceLayoutStore.getState().explorerSidebarPaneIdByWorkspace[WORKSPACE_KEY],
    ).toBeUndefined();
    expect(isExplorerSidebarOpen({ isCompact: false, workspaceKey: WORKSPACE_KEY })).toBe(false);

    // 6. Deactivate Thor dual screen (return to single screen).
    __setThorDualActiveForTest(false);
    expect(getIsThorDualActive()).toBe(false);
    expect(shouldPreventSidebarToggle(getIsThorDualActive())).toBe(false);

    // 7. Verify standard single-screen behavior works normally.
    const singleScreenPaneId = showExplorerSidebar({
      isCompact: false,
      workspaceKey: WORKSPACE_KEY,
    });
    expect(singleScreenPaneId).toBeTruthy();
    expect(useWorkspaceLayoutStore.getState().explorerSidebarPaneIdByWorkspace[WORKSPACE_KEY]).toBe(
      singleScreenPaneId,
    );
    expect(isExplorerSidebarOpen({ isCompact: false, workspaceKey: WORKSPACE_KEY })).toBe(true);

    // Toggling in single screen hides the explorer.
    toggleExplorerSidebar({
      isCompact: false,
      workspaceKey: WORKSPACE_KEY,
    });
    expect(isExplorerSidebarOpen({ isCompact: false, workspaceKey: WORKSPACE_KEY })).toBe(false);
  });

  it("blocks openWorkspacePullRequest from writing to explorer store when dual active, and restores in single screen", () => {
    // 1. Dual screen active
    __setThorDualActiveForTest(true);
    const dualResult = openWorkspacePullRequest({
      workspaceKey: WORKSPACE_KEY,
      isCompact: false,
      destination: "explorer",
    });
    expect(dualResult).toBeNull();
    expect(
      useWorkspaceLayoutStore.getState().explorerSidebarPaneIdByWorkspace[WORKSPACE_KEY],
    ).toBeUndefined();
    expect(isExplorerSidebarOpen({ isCompact: false, workspaceKey: WORKSPACE_KEY })).toBe(false);

    // 2. Single screen active
    __setThorDualActiveForTest(false);
    const singleResult = openWorkspacePullRequest({
      workspaceKey: WORKSPACE_KEY,
      isCompact: false,
      destination: "explorer",
    });
    expect(singleResult).toBeTruthy();
    expect(
      useWorkspaceLayoutStore.getState().explorerSidebarPaneIdByWorkspace[WORKSPACE_KEY],
    ).toBeTruthy();
    expect(isExplorerSidebarOpen({ isCompact: false, workspaceKey: WORKSPACE_KEY })).toBe(true);
  });

  it("blocks autoOpenWorkspacePullRequest from writing to explorer store when dual active, and restores in single screen", () => {
    // 1. Dual screen active
    __setThorDualActiveForTest(true);
    const dualResult = autoOpenWorkspacePullRequest({
      workspaceKey: WORKSPACE_KEY,
      destination: "explorer",
    });
    expect(dualResult).toBeNull();
    expect(
      useWorkspaceLayoutStore.getState().pullRequestTabAutoOpenedByWorkspace[WORKSPACE_KEY],
    ).toBeUndefined();

    // 2. Single screen active
    __setThorDualActiveForTest(false);
    const singleResult = autoOpenWorkspacePullRequest({
      workspaceKey: WORKSPACE_KEY,
      destination: "explorer",
    });
    expect(singleResult).toBeTruthy();
    expect(
      useWorkspaceLayoutStore.getState().pullRequestTabAutoOpenedByWorkspace[WORKSPACE_KEY],
    ).toBe(true);
  });

  it("blocks createPluginNavigation from opening explorer sidebar when dual active, and restores in single screen", () => {
    const nav = createPluginNavigation({ serverId: "server-1", workspaceId: "ws-clean-test" });

    // 1. Dual screen active
    __setThorDualActiveForTest(true);
    nav.openWorkspacePanel("test-plugin", "test-panel", "explorer");
    expect(
      useWorkspaceLayoutStore.getState().explorerSidebarPaneIdByWorkspace[WORKSPACE_KEY],
    ).toBeUndefined();
    expect(isExplorerSidebarOpen({ isCompact: false, workspaceKey: WORKSPACE_KEY })).toBe(false);

    // 2. Single screen active
    __setThorDualActiveForTest(false);
    nav.openWorkspacePanel("test-plugin", "test-panel", "explorer");
    expect(
      useWorkspaceLayoutStore.getState().explorerSidebarPaneIdByWorkspace[WORKSPACE_KEY],
    ).toBeTruthy();
    expect(isExplorerSidebarOpen({ isCompact: false, workspaceKey: WORKSPACE_KEY })).toBe(true);
  });
});

describe("P2-04 Dual-screen active wiring regression", () => {
  it("when isDualActive is true, forces sidebar hidden, suppresses explorer, hides header, and retains all tabs in wide-screen branch", () => {
    // Set up dual active state
    __setThorDualActiveForTest(true);

    const isDualActive = getIsThorDualActive();
    expect(isDualActive).toBe(true);
    expect(useIsThorDualActive()).toBe(true);

    // Set up user preferences: left sidebar dock open, header visible, explorer open with tabs
    usePanelStore.setState({
      desktop: {
        agentListOpen: true,
        focusModeEnabled: false,
      },
    });

    const store = useWorkspaceLayoutStore.getState();
    const explorerPaneId = store.showExplorerSidebar(WORKSPACE_KEY);
    store.openTab({
      workspaceKey: WORKSPACE_KEY,
      target: { kind: "files" },
      intent: "reveal",
      placement: { mode: "pane", paneId: explorerPaneId! },
    });

    const currentLayout = useWorkspaceLayoutStore.getState().layoutByWorkspace[WORKSPACE_KEY]!;
    const mainPaneId = currentLayout.focusedPaneId;
    store.openTab({
      workspaceKey: WORKSPACE_KEY,
      target: { kind: "agent", agentId: "agent-alpha" },
      intent: "reveal",
      placement: { mode: "pane", paneId: mainPaneId! },
    });
    store.openTab({
      workspaceKey: WORKSPACE_KEY,
      target: { kind: "terminal", terminalId: "term-alpha" },
      intent: "reveal",
      placement: { mode: "pane", paneId: mainPaneId! },
    });

    // 1. Sidebar presentation is forced to 'hidden'
    const sidebarPresentation = resolveThorCleanSidebarPresentation({
      isDualActive,
      standardPresentation: "dock",
    });
    expect(sidebarPresentation).toBe("hidden");

    // 2. Sidebar mounting is disabled
    expect(resolveThorCleanSidebarMount({ isDualActive, mounted: true })).toBe(false);

    // 3. Chrome controls and gestures are disabled
    expect(resolveThorCleanSidebarControlsEnabled({ isDualActive, controlsEnabled: true })).toBe(
      false,
    );
    expect(resolveThorCleanGestureEnabled({ isDualActive, gestureEnabled: true })).toBe(false);

    // 4. Screen header is hidden, but top inset is preserved for chrome below status bar
    expect(resolveThorCleanShowScreenHeader({ isDualActive, standardShowHeader: true })).toBe(
      false,
    );
    expect(resolveThorCleanTopInset({ isDualActive, topInset: 24 })).toBe(24);

    // 5. Explorer dock is closed
    expect(resolveThorCleanExplorerIsOpen({ isDualActive, standardIsOpen: true })).toBe(false);
    expect(resolveThorCleanExplorerVisible({ isDualActive, explorerShowing: true })).toBe(false);

    // 6. Focus mode enabled is false (standard wide-screen branch in SplitContainer, exit focus button not rendered)
    expect(resolveThorCleanFocusModeEnabled({ isDualActive, focusModeEnabled: false })).toBe(false);

    // 7. Tabs in layout are fully retained
    const layout = useWorkspaceLayoutStore.getState().layoutByWorkspace[WORKSPACE_KEY]!;
    const allTabs = extractTabIds(layout.root);
    expect(allTabs.length).toBeGreaterThanOrEqual(3);

    // 8. When dual-screen turns off, values restore immediately without persistence mutation
    __setThorDualActiveForTest(false);
    const isDualActiveOff = getIsThorDualActive();
    expect(isDualActiveOff).toBe(false);
    expect(
      resolveThorCleanSidebarPresentation({
        isDualActive: isDualActiveOff,
        standardPresentation: "dock",
      }),
    ).toBe("dock");
    expect(resolveThorCleanSidebarMount({ isDualActive: isDualActiveOff, mounted: true })).toBe(
      true,
    );
    expect(
      resolveThorCleanShowScreenHeader({ isDualActive: isDualActiveOff, standardShowHeader: true }),
    ).toBe(true);
    expect(resolveThorCleanTopInset({ isDualActive: isDualActiveOff, topInset: 24 })).toBe(0);
    expect(
      resolveThorCleanExplorerIsOpen({ isDualActive: isDualActiveOff, standardIsOpen: true }),
    ).toBe(true);
  });
});

describe("B3 Thor clean top inset under Android status bar", () => {
  it("when isDualActive is true, returns topInset from safe area insets", () => {
    expect(resolveThorCleanTopInset({ isDualActive: true, topInset: 24 })).toBe(24);
    expect(resolveThorCleanTopInset({ isDualActive: true, topInset: 32.5 })).toBe(32.5);
    expect(resolveThorCleanTopInset({ isDualActive: true, topInset: 0 })).toBe(0);
  });

  it("when isDualActive is true, clamps negative insets to 0", () => {
    expect(resolveThorCleanTopInset({ isDualActive: true, topInset: -10 })).toBe(0);
  });

  it("when isDualActive is false, always returns 0 regardless of topInset", () => {
    expect(resolveThorCleanTopInset({ isDualActive: false, topInset: 24 })).toBe(0);
    expect(resolveThorCleanTopInset({ isDualActive: false, topInset: 48 })).toBe(0);
    expect(resolveThorCleanTopInset({ isDualActive: false, topInset: 0 })).toBe(0);
  });
});
