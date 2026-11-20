/** @vitest-environment jsdom */
import React, { act } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UsageHost } from "@/usage/model";
import type { UsageReportEntry } from "@/usage/types";

const revealSpy = vi.hoisted(() => vi.fn());
vi.mock("../../keys/lower-scroll-sink", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../keys/lower-scroll-sink")>()),
  useLowerScrollReveal: () => revealSpy,
}));

const state = vi.hoisted(() => ({
  hosts: [] as UsageHost[],
  pickedServerId: null as string | null,
  reportsByHost: {} as Record<string, UsageReportEntry[]>,
  requestedHost: null as string | null,
  updateSettings: vi.fn(),
}));

vi.mock("@floating-ui/react-native", () => ({
  flip: () => ({}),
  offset: () => ({}),
  shift: () => ({}),
  size: () => ({}),
  useFloating: () => ({
    refs: { setFloating: () => {}, setOffsetParent: () => {} },
    floatingStyles: {},
    update: () => {},
  }),
}));

vi.mock("@/hooks/use-is-local-daemon", () => ({
  useLocalDaemonServerId: () => null,
  useIsLocalDaemon: () => false,
}));

// The daemon side of usage: the tab's job is to ask the right host, not to fetch.
vi.mock("@/usage/queries", () => ({
  useUsageHosts: () => state.hosts,
  useHostUsage: (serverId: string) => {
    state.requestedHost = serverId;
    return {
      view: { kind: "ready", reports: state.reportsByHost[serverId] ?? [], isRefreshing: false },
      refresh: vi.fn(),
    };
  },
  useReportRefresh: () => ({ refresh: vi.fn(), refreshState: "idle" }),
}));

vi.mock("@/usage/setting", () => ({
  useUsageSetting: () => ({
    supported: false,
    error: null,
    enabled: true,
    ready: true,
    setEnabled: vi.fn(),
    turnOn: vi.fn(),
  }),
}));

// The cog's own popover and sheet are Paseo's, not the tab's.
vi.mock("@/usage/options", () => ({ UsageOptions: () => null }));
// Its gauge icon is not in the lucide test stub; the card's own tests cover it.
vi.mock("@/usage/source-icon", () => ({ UsageSourceIcon: () => null }));

vi.mock("@/hooks/use-settings", () => ({
  useAppSettings: () => ({
    settings: {
      usage: { displayAs: "used", pins: null, serverId: state.pickedServerId },
      sidebarFooterItems: [],
    },
    updateSettings: state.updateSettings,
    isPending: false,
    error: null,
  }),
}));

vi.mock("@/plugins/registry", () => ({ useInstalledPlugins: () => [] }));

vi.mock("@/constants/layout", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/constants/layout")>()),
  useIsCompactFormFactor: () => true,
}));

vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useTranslation: () => ({
    t: (key: string, values?: Record<string, unknown>) =>
      values ? `${key}:${JSON.stringify(values)}` : key,
    i18n: { language: "en", resolvedLanguage: "en" },
  }),
}));

vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

import { visibleWorkspaceStore } from "../../shared/visible-workspace";
import { ConsoleUsageTab } from "./usage-tab";
import { ThorFocusScope } from "../../focus/thor-focus-scope";
import { thorFocus } from "../../focus/focus-store";

function host(serverId: string, supportsUsage = true): UsageHost {
  return { serverId, label: serverId, isConnected: true, supportsUsage };
}

function report(id: string): UsageReportEntry {
  return {
    id,
    account: { label: "work" },
    fetchedAt: "2026-11-09T10:00:00.000Z",
    sourceId: "claude",
    sourceLabel: "Claude",
    report: {
      status: "available",
      planLabel: "Max",
      windows: [{ id: "session", label: "Session", usedPct: 42 }],
    },
  };
}

let unpublish: (() => void) | null = null;

function showWorkspace(serverId: string) {
  unpublish?.();
  unpublish = visibleWorkspaceStore.publish({
    selection: { serverId, workspaceId: "ws" },
    ready: true,
  });
}

beforeEach(() => {
  state.hosts = [host("host-a"), host("host-b")];
  state.pickedServerId = null;
  state.requestedHost = null;
  state.reportsByHost = { "host-a": [report("report-a")], "host-b": [report("report-b")] };
  state.updateSettings.mockClear();
});

afterEach(() => {
  cleanup();
  thorFocus.reset();
  unpublish?.();
  unpublish = null;
});

describe("ConsoleUsageTab", () => {
  it("shows the host the upper screen's workspace lives on, with that host's reports", () => {
    showWorkspace("host-b");
    render(<ConsoleUsageTab />);

    expect(screen.getByTestId("console-usage-host-host-b")).toBeTruthy();
    expect(screen.queryByTestId("console-usage-host-host-a")).toBeNull();
    expect(screen.getByTestId("usage-report-report-b")).toBeTruthy();
    expect(screen.queryByTestId("usage-report-report-a")).toBeNull();
    expect(state.requestedHost).toBe("host-b");
  });

  it("reveals a focused refresh button", () => {
    showWorkspace("host-a");
    render(
      <ThorFocusScope root>
        <ConsoleUsageTab />
      </ThorFocusScope>,
    );
    act(() =>
      thorFocus.setRect("usage-refresh-focus-report-a", { x: 0, y: 900, width: 48, height: 48 }),
    );
    revealSpy.mockClear();
    act(() => thorFocus.move("down"));
    expect(revealSpy).toHaveBeenCalledWith(expect.objectContaining({ y: 900 }));
  });

  it("drops the title row: no refresh-all and no settings cog on the lower screen", () => {
    showWorkspace("host-a");
    render(<ConsoleUsageTab />);

    expect(screen.queryByTestId("usage-refresh-all")).toBeNull();
    expect(screen.queryByTestId("usage-options-menu")).toBeNull();
    // Each card refreshes itself instead.
    expect(screen.getAllByTestId("usage-refresh").length).toBeGreaterThan(0);
  });

  it("keeps the host filter while there is a host to choose", () => {
    showWorkspace("host-a");
    render(<ConsoleUsageTab />);

    expect(screen.getByTestId("usage-host-filter-trigger")).toBeTruthy();
  });

  it("follows the saved host pick over the workspace's host, as Paseo's usage surface does", () => {
    state.pickedServerId = "host-b";
    showWorkspace("host-a");
    render(<ConsoleUsageTab />);

    expect(screen.getByTestId("console-usage-host-host-b")).toBeTruthy();
    expect(state.requestedHost).toBe("host-b");
  });

  it("falls back to the first host that reports usage while no workspace is on the upper screen", () => {
    render(<ConsoleUsageTab />);

    expect(screen.getByTestId("console-usage-host-host-a")).toBeTruthy();
    expect(state.requestedHost).toBe("host-a");
  });

  it("says there is no host when none is connected", () => {
    state.hosts = [];
    showWorkspace("host-a");
    render(<ConsoleUsageTab />);

    expect(screen.getByText("providerUsage.noHosts")).toBeTruthy();
    expect(screen.queryByTestId("console-usage-scroll")).toBeNull();
  });

  it("keeps the card to one secondary line: the freshness and the account share it", () => {
    // R1-15: two lines (freshness above, account in the footer) cost the second card its place on
    // screen. One line carries both.
    state.reportsByHost = { "host-a": [{ ...report("report-a"), account: { label: "work" } }] };
    showWorkspace("host-a");
    render(<ConsoleUsageTab />);

    const lines = screen.getAllByTestId("usage-freshness");
    expect(lines).toHaveLength(1);
    expect(lines[0].textContent).toContain("providerUsage.timing");
    expect(lines[0].textContent).toContain("work");
  });
});
