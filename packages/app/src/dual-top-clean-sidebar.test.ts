/**
 * @vitest-environment jsdom
 */
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import {
  resolveLeftSidebarPresentation,
  resolveDesktopSidebarVisibility,
} from "@/components/desktop-sidebar-layout";
import {
  resolveThorCleanSidebarCollapseOnDualExit,
  resolveThorCleanSidebarMount,
  resolveThorCleanSidebarPresentation,
  useThorCleanSidebarCollapseOnDualExit,
} from "@/dual-top-clean";
import { usePanelStore } from "@/stores/panel-store";

interface HookProps {
  isDualActive: boolean;
  isCompact: boolean;
}

function renderSidebarCollapseHook(initialProps: HookProps) {
  return renderHook((props: HookProps) => useThorCleanSidebarCollapseOnDualExit(props), {
    initialProps,
  });
}

/** The left sidebar presentation the top screen ends up with, through upstream's own resolution. */
function resolveTopScreenSidebarPresentation(input: { isDualActive: boolean; isCompact: boolean }) {
  const standardPresentation = resolveLeftSidebarPresentation({
    chromeEnabled: true,
    isCompactLayout: input.isCompact,
    isFocusModeEnabled: false,
    desktopSidebarVisible: resolveDesktopSidebarVisibility({
      chromeEnabled: true,
      isCompactLayout: input.isCompact,
      isMounted: true,
      isOpen: usePanelStore.getState().desktop.agentListOpen,
      canShare: true,
    }),
  });
  return resolveThorCleanSidebarPresentation({
    isDualActive: input.isDualActive,
    standardPresentation,
  });
}

beforeEach(() => {
  usePanelStore.setState({
    mobilePanel: { target: "agent", revision: 0 },
    desktop: { agentListOpen: true, focusModeEnabled: false },
  });
});

describe("R-03 switching the bottom screen off collapses the left sidebar", () => {
  it("hides the docked sidebar once the dual-screen session ends", () => {
    const { rerender } = renderSidebarCollapseHook({ isDualActive: false, isCompact: false });

    // The user has the dock open, exactly like a single-screen user would.
    expect(resolveTopScreenSidebarPresentation({ isDualActive: false, isCompact: false })).toBe(
      "dock",
    );

    // Dual-screen mode hides the sidebar without writing the user's preference.
    rerender({ isDualActive: true, isCompact: false });
    expect(usePanelStore.getState().desktop.agentListOpen).toBe(true);
    expect(resolveTopScreenSidebarPresentation({ isDualActive: true, isCompact: false })).toBe(
      "hidden",
    );

    // Bottom screen off: the sidebar stays collapsed and the tab row starts at the left edge.
    rerender({ isDualActive: false, isCompact: false });
    expect(usePanelStore.getState().desktop.agentListOpen).toBe(false);
    expect(resolveTopScreenSidebarPresentation({ isDualActive: false, isCompact: false })).toBe(
      "overlay",
    );
  });

  it("closes the compact overlay drawer when the bottom screen goes away", () => {
    usePanelStore.setState({ mobilePanel: { target: "agent-list", revision: 1 } });

    const { rerender } = renderSidebarCollapseHook({ isDualActive: false, isCompact: true });
    rerender({ isDualActive: true, isCompact: true });
    rerender({ isDualActive: false, isCompact: true });

    expect(usePanelStore.getState().mobilePanel.target).toBe("agent");
  });
});

describe("R-03 the user can still open the sidebar after the collapse", () => {
  it("keeps the sidebar open once the user opens it, and does not collapse it again", () => {
    const { rerender } = renderSidebarCollapseHook({ isDualActive: false, isCompact: false });
    rerender({ isDualActive: true, isCompact: false });
    rerender({ isDualActive: false, isCompact: false });
    expect(usePanelStore.getState().desktop.agentListOpen).toBe(false);

    usePanelStore.getState().openDesktopAgentList();
    expect(resolveTopScreenSidebarPresentation({ isDualActive: false, isCompact: false })).toBe(
      "dock",
    );

    // Later single-screen re-renders, including compact-layout changes, leave the choice alone.
    rerender({ isDualActive: false, isCompact: true });
    rerender({ isDualActive: false, isCompact: false });
    expect(usePanelStore.getState().desktop.agentListOpen).toBe(true);
    expect(resolveTopScreenSidebarPresentation({ isDualActive: false, isCompact: false })).toBe(
      "dock",
    );
  });
});

describe("R-03 turning the bottom screen back on leaves no residue", () => {
  it("shows the clean dual-screen layout again regardless of the single-screen choice", () => {
    const { rerender } = renderSidebarCollapseHook({ isDualActive: false, isCompact: false });
    rerender({ isDualActive: true, isCompact: false });
    rerender({ isDualActive: false, isCompact: false });

    // The user reopens the sidebar while in single-screen layout.
    usePanelStore.getState().openDesktopAgentList();

    rerender({ isDualActive: true, isCompact: false });
    expect(resolveTopScreenSidebarPresentation({ isDualActive: true, isCompact: false })).toBe(
      "hidden",
    );
    expect(resolveThorCleanSidebarMount({ isDualActive: true, mounted: true })).toBe(false);

    // And the next bottom screen off collapses it again.
    rerender({ isDualActive: false, isCompact: false });
    expect(usePanelStore.getState().desktop.agentListOpen).toBe(false);
  });
});

describe("R-03 single-screen users keep upstream behavior", () => {
  it("never collapses without a dual-screen session, and follows the user's own toggles", () => {
    const { rerender } = renderSidebarCollapseHook({ isDualActive: false, isCompact: false });

    rerender({ isDualActive: false, isCompact: true });
    rerender({ isDualActive: false, isCompact: false });
    expect(usePanelStore.getState().desktop.agentListOpen).toBe(true);

    usePanelStore.getState().closeDesktopAgentList();
    expect(resolveTopScreenSidebarPresentation({ isDualActive: false, isCompact: false })).toBe(
      "overlay",
    );

    usePanelStore.getState().openDesktopAgentList();
    expect(resolveTopScreenSidebarPresentation({ isDualActive: false, isCompact: false })).toBe(
      "dock",
    );
  });

  it("reports the collapse only for the dual-active to single-screen edge", () => {
    expect(
      resolveThorCleanSidebarCollapseOnDualExit({ isDualActive: false, wasDualActive: true }),
    ).toBe(true);
    expect(
      resolveThorCleanSidebarCollapseOnDualExit({ isDualActive: true, wasDualActive: true }),
    ).toBe(false);
    expect(
      resolveThorCleanSidebarCollapseOnDualExit({ isDualActive: false, wasDualActive: false }),
    ).toBe(false);
    expect(
      resolveThorCleanSidebarCollapseOnDualExit({ isDualActive: true, wasDualActive: false }),
    ).toBe(false);
  });
});
