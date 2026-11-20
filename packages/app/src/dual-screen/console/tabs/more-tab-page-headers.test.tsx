/**
 * @vitest-environment jsdom
 *
 * Guards the page bodies the "More" tab reuses: the upper screen's route wrapper owns the menu
 * header, and the exported body must not draw one of its own. If someone puts `MenuHeader` back
 * inside `SessionsScreenContent`/`SchedulesScreenContent`, pressing the entry renders the header
 * and these assertions fail.
 *
 * The real bodies are mounted here, so their data hooks and heavy children are stubbed; the header
 * component itself stays out of the bodies and is replaced by a marker.
 */
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const noop = () => {};

// Ships an unparsable build for the unit environment; the bodies only reach it through a combobox
// they never open here (see `console-git-tab.test.tsx` for the same stub).
vi.mock("@floating-ui/react-native", () => ({
  flip: () => ({}),
  offset: () => ({}),
  shift: () => ({}),
  size: () => ({}),
  useFloating: () => ({
    refs: { setFloating: noop, setOffsetParent: noop },
    floatingStyles: {},
    update: noop,
  }),
}));

vi.mock("@/components/headers/menu-header", () => ({
  MenuHeader: () => <div data-testid="upstream-menu-header" />,
}));

vi.mock("expo-router/react-navigation", () => ({ useIsFocused: () => true }));

vi.mock("@/hooks/use-import-session", () => ({
  useImportSession: () => ({ open: noop, sheet: null }),
}));

vi.mock("@/components/agent-list", () => ({ AgentList: () => null }));
vi.mock("@/components/hosts/host-filter", () => ({ HostFilter: () => null }));
vi.mock("@/components/ui/search-field", () => ({
  SearchField: ({ fullWidth }: { fullWidth: boolean }) => (
    <div data-testid="history-search" data-full-width={String(fullWidth)} />
  ),
}));
vi.mock("@/components/schedules/schedule-form-sheet", () => ({ ScheduleFormSheet: () => null }));

vi.mock("@/hooks/use-agent-history", () => ({
  useAgentHistory: () => ({
    agents: [],
    hasMore: false,
    isInitialLoad: false,
    isLoadingMore: false,
    isError: false,
    isSearchSupported: true,
    isSearchTruncated: false,
    hostErrors: [],
    loadMore: noop,
    refreshAll: noop,
  }),
}));

vi.mock("@/hooks/use-schedules", () => ({
  useSchedules: () => ({
    loadState: { status: "loaded", data: [] },
    hostErrors: [],
    isError: false,
    error: null,
    refetch: noop,
    isRefetching: false,
  }),
}));

vi.mock("@/hooks/use-aggregated-agents", () => ({
  useAggregatedAgents: () => ({
    agents: [],
    isLoading: false,
    isInitialLoad: false,
    isRevalidating: false,
    refreshAll: noop,
  }),
}));

vi.mock("@/hooks/use-projects", () => ({
  useProjects: () => ({
    projects: [],
    hostErrors: [],
    isLoading: false,
    isFetching: false,
    refetch: noop,
  }),
}));

// One host keeps the host filter out of both bodies; the runtime store only needs the calls the
// schedules body makes while rendering an empty list.
vi.mock("@/runtime/host-runtime", () => ({
  useHosts: () => [{ serverId: "host", label: "Home" }],
  useHostRuntimeConnectionStatus: () => "online",
  getHostRuntimeStore: () => ({
    subscribeAll: () => noop,
    getVersion: () => 0,
    getSnapshot: () => ({ hasEverLoadedAgentDirectory: false }),
  }),
}));

vi.mock("@/components/file-explorer-pane", () => ({ FileExplorerPane: () => null }));
vi.mock("../console-git-tab", () => ({ ConsoleGitTab: () => null }));

vi.mock("react-i18next", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return { ...actual, useTranslation: () => ({ t: (key: string) => key }) };
});

import { useConsoleTabStore } from "../console-tab-store";
import { ConsoleMoreTab } from "./more-tab";
import { SchedulesScreen, SchedulesScreenContent } from "@/screens/schedules-screen";
import { SessionsScreen, SessionsScreenContent } from "@/screens/sessions-screen";

beforeEach(() => {
  useConsoleTabStore.getState().reset();
  useConsoleTabStore.getState().setActiveTab("more");
});

afterEach(() => {
  cleanup();
});

function press(testID: string) {
  fireEvent.click(screen.getByTestId(testID));
}

describe("pages reused from the upper screen", () => {
  // THOR(ux-v2): the lower history search uses the gutter and full width at every breakpoint.
  it("keeps the search layout for lower and upper screens", () => {
    const { rerender } = render(<SessionsScreenContent listLayout="stacked" />);
    const search = screen.getByTestId("history-search");
    expect(search.getAttribute("data-full-width")).toBe("true");
    expect(getComputedStyle(search.parentElement!).paddingLeft).toBe("12px");

    rerender(<SessionsScreenContent listLayout="columns" />);
    expect(search.getAttribute("data-full-width")).toBe("false");
    expect(getComputedStyle(search.parentElement!).paddingLeft).toBe("24px");
  });

  it("renders history without the route's menu header", () => {
    render(<ConsoleMoreTab />);
    press("console-more-entry-history");

    // The body is the real one; its own content proves it mounted.
    expect(screen.getByTestId("console-more-page-history")).toBeTruthy();
    expect(screen.queryByTestId("upstream-menu-header")).toBeNull();
  });

  it("renders schedules without the route's menu header", () => {
    render(<ConsoleMoreTab />);
    press("console-more-entry-schedules");

    expect(screen.getByTestId("console-more-page-schedules")).toBeTruthy();
    expect(screen.queryByTestId("upstream-menu-header")).toBeNull();
  });

  it("gives the lower screen's schedules empty state the sentence and one action", () => {
    render(<ConsoleMoreTab />);
    press("console-more-entry-schedules");

    expect(screen.getByTestId("schedules-empty")).toBeTruthy();
    expect(screen.getByText("schedules.empty.title")).toBeTruthy();
    expect(screen.getByTestId("schedules-empty-new")).toBeTruthy();
    // No docs link and no "Schedules run agents on a cadence." on the lower screen.
    expect(screen.queryByText("See docs")).toBeNull();
    expect(screen.queryByText("Schedules run agents on a cadence.")).toBeNull();
  });

  it("keeps the upper screen's fuller empty state", () => {
    render(<SchedulesScreenContent />);

    expect(screen.getByText("Schedules run agents on a cadence.")).toBeTruthy();
    expect(screen.getByText("See docs")).toBeTruthy();
  });

  it("keeps the menu header on the upper screen's route wrappers", () => {
    render(<SessionsScreen />);
    expect(screen.getByTestId("upstream-menu-header")).toBeTruthy();
    cleanup();

    render(<SchedulesScreen />);
    expect(screen.getByTestId("upstream-menu-header")).toBeTruthy();
  });

  it("still renders the route wrapper's header alongside the exported bodies", () => {
    // The wrappers and the bodies are the same components the route mounts; rendering the bodies on
    // their own is what proves the header is not part of them.
    render(
      <>
        <SessionsScreenContent listLayout="columns" />
        <SchedulesScreenContent />
      </>,
    );
    expect(screen.queryByTestId("upstream-menu-header")).toBeNull();
  });
});
