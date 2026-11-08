import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: vi.fn(async () => null),
    setItem: vi.fn(async () => undefined),
    removeItem: vi.fn(async () => undefined),
  },
}));

import { usePanelStore } from "@/stores/panel-store";
import {
  collectAllTabs,
  selectExplorerSidebarPaneId,
  useWorkspaceLayoutStore,
} from "@/stores/workspace-layout-store";
import { isExplorerSidebarOpen, showExplorerSidebar } from "@/workspace-tabs/explorer-sidebar";
import {
  resolveThorCleanExplorerIsOpen,
  resolveThorCleanExplorerVisible,
  resolveThorCleanFocusModeEnabled,
  resolveThorCleanGestureEnabled,
  resolveThorCleanShowScreenHeader,
  resolveThorCleanSidebarControlsEnabled,
  resolveThorCleanSidebarMount,
  resolveThorCleanSidebarPresentation,
  shouldPreventSidebarToggle,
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
