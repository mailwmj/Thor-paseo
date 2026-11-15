/**
 * @vitest-environment jsdom
 */
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The bottom screen's own portal tree, as in bottom-screen-providers.test.tsx: the portal host is a
// native surface and adds nothing to what this test is about.
vi.mock("@gorhom/portal", () => ({
  Portal: () => null,
  PortalProvider: ({ children }: { children: React.ReactNode }) => children,
  PortalHost: () => null,
}));

vi.mock("@/agent-profiles/internal/agent-profile-glyph", () => ({
  AgentProfileGlyph: () => null,
}));

const noop = () => {};

// Vitest's global `expo-router` mock does not cover this subpath, and its build does not parse here.
vi.mock("expo-router/react-navigation", () => ({ useIsFocused: () => true }));

// The shared bottom-sheet double refuses to answer `useBottomSheetModal`; the approval-preemption
// provider in this tree only needs `dismissAll`.
vi.mock("@gorhom/bottom-sheet", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useBottomSheetModal: () => ({ dismissAll: noop }),
}));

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

// Everything the page needs for its data and its rows is stubbed, so the only real upstream pieces
// left in the tree are the ones that read the add-host flow: `useImportSession` → `useHostChooser`.
const historyListProps = vi.hoisted(() => ({ layout: undefined as string | undefined }));

vi.mock("@/hooks/use-agent-history", () => ({
  useAgentHistory: () => ({
    agents: [{ serverId: "server-1", id: "agent-1", lastActivityAt: new Date(0) }],
    hasMore: false,
    isInitialLoad: false,
    isLoadingMore: false,
    isError: false,
    isSearchSupported: false,
    isSearchTruncated: false,
    hostErrors: [],
    loadMore: noop,
    refreshAll: noop,
  }),
}));
vi.mock("@/components/agent-list", () => ({
  AgentList: ({ layout }: { layout?: string }) => {
    historyListProps.layout = layout;
    return null;
  },
}));
vi.mock("@/components/hosts/host-filter", () => ({ HostFilter: () => null }));

import { useAddHost } from "@/hosts/add-host";
import { BottomScreenProviders } from "../../bottom-screen-providers";
import { sharedRootInstances } from "../../shared/instances";
import { useConsoleTabStore } from "../console-tab-store";
import { ConsoleMoreTab } from "./more-tab";

/**
 * B6/B10: “更多 → 历史” is the upstream `SessionsScreenContent`, which reaches `useAddHost` through
 * `useImportSession → useHostChooser`. Under the lower screen's provider tree that throws unless the
 * tree supplies the add-host flow, so this renders the real page rather than a stand-in.
 */
describe("ConsoleMoreTab history page providers", () => {
  beforeEach(() => {
    useConsoleTabStore.getState().reset();
    useConsoleTabStore.getState().openMoreSubpage("history");
  });

  afterEach(() => {
    cleanup();
    useConsoleTabStore.getState().reset();
    closeSharedAddHost();
  });

  it("renders the history page inside the bottom-screen provider tree", () => {
    render(
      <BottomScreenProviders>
        <ConsoleMoreTab />
      </BottomScreenProviders>,
    );

    expect(screen.getByTestId("console-more-page-history")).toBeTruthy();
  });

  it("asks the history list for the two-line layout", () => {
    historyListProps.layout = undefined;

    render(
      <BottomScreenProviders>
        <ConsoleMoreTab />
      </BottomScreenProviders>,
    );

    expect(historyListProps.layout).toBe("stacked");
  });

  it("gives the lower screen the upper root's add-host flow, not a private copy", () => {
    const probe: { open: (() => void) | null } = { open: null };

    function AddHostProbe() {
      probe.open = useAddHost();
      return null;
    }

    render(
      <BottomScreenProviders>
        <AddHostProbe />
      </BottomScreenProviders>,
    );

    expect(sharedRootInstances.addHost.store.getState().session).toBeNull();
    expect(probe.open).toBeTypeOf("function");
    probe.open?.();

    // The shared flow opened, which is what makes the upper root's `AddHostFlowHost` draw it.
    expect(sharedRootInstances.addHost.store.getState().session).not.toBeNull();
  });
});

function closeSharedAddHost() {
  sharedRootInstances.addHost.store.getState().session?.close();
}
