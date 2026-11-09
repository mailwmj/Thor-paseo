/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const LABELS: Record<string, string> = {
  "console.tabs.files": "文件",
  "console.tabs.git": "Git",
  "sidebar.actions.hosts": "主机",
  "sidebar.sections.sessions": "历史",
  "sidebar.sections.search": "搜索",
  "sidebar.sections.schedules": "定时任务",
  "sidebar.actions.settings": "设置",
  "common.actions.back": "返回",
};

const HOSTS = [
  { serverId: "host-a", label: "Home" },
  { serverId: "host-b", label: "Office" },
];

const spies = vi.hoisted(() => ({
  openWorkspaceTargetAtLocation: vi.fn(),
  openHostOverview: vi.fn(),
  routerPush: vi.fn(),
  sessionsHeader: [] as unknown[],
  schedulesHeader: [] as unknown[],
  fileExplorer: [] as {
    serverId: string;
    workspaceId?: string | null;
    workspaceRoot: string;
    onOpenFile?: (path: string) => void;
  }[],
}));

vi.mock("@/workspace-tabs/open-beside", () => ({
  openWorkspaceTargetAtLocation: (input: unknown) => spies.openWorkspaceTargetAtLocation(input),
}));

vi.mock("@/navigation/settings-navigation", () => ({
  openHostOverview: (serverId: string) => spies.openHostOverview(serverId),
}));

vi.mock("expo-router", () => ({
  router: { push: (href: string) => spies.routerPush(href) },
}));

vi.mock("@/components/file-explorer-pane", () => ({
  FileExplorerPane: (props: {
    serverId: string;
    workspaceId?: string | null;
    workspaceRoot: string;
    onOpenFile?: (path: string) => void;
  }) => {
    spies.fileExplorer.push(props);
    return (
      <div
        data-testid="file-explorer-pane"
        data-server={props.serverId}
        data-workspace={props.workspaceId ?? ""}
        data-root={props.workspaceRoot}
      />
    );
  },
}));

vi.mock("../console-git-tab", () => ({
  ConsoleGitTab: () => <div data-testid="console-git-tab" />,
}));

vi.mock("@/screens/sessions-screen", () => ({
  SessionsScreenContent: ({ header }: { header?: unknown }) => {
    spies.sessionsHeader.push(header);
    return <div data-testid="sessions-content" />;
  },
}));

vi.mock("@/screens/schedules-screen", () => ({
  SchedulesScreenContent: ({ header }: { header?: unknown }) => {
    spies.schedulesHeader.push(header);
    return <div data-testid="schedules-content" />;
  },
}));

vi.mock("@/stores/session-store-hooks", () => ({
  useWorkspaceDirectory: (serverId: string | null) => (serverId ? "/work/thor" : null),
}));

vi.mock("@/runtime/host-runtime", () => ({
  useHosts: () => HOSTS,
  useHostRuntimeConnectionStatus: () => "online",
}));

vi.mock("react-i18next", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    useTranslation: () => ({ t: (key: string) => LABELS[key] ?? key }),
  };
});

import { useKeyboardShortcutsStore } from "@/stores/keyboard-shortcuts-store";
import { useConsoleTabStore } from "../console-tab-store";
import { visibleWorkspaceStore } from "../../shared/visible-workspace";
import { ConsoleMoreTab } from "./more-tab";

let unpublish: (() => void) | null = null;

beforeEach(() => {
  spies.openWorkspaceTargetAtLocation.mockClear();
  spies.openHostOverview.mockClear();
  spies.routerPush.mockClear();
  spies.fileExplorer.length = 0;
  spies.sessionsHeader.length = 0;
  spies.schedulesHeader.length = 0;
  useConsoleTabStore.getState().reset();
  useKeyboardShortcutsStore.getState().setCommandCenterOpen(false);
  unpublish = visibleWorkspaceStore.publish({
    selection: { serverId: "host", workspaceId: "ws" },
    ready: true,
  });
});

afterEach(() => {
  cleanup();
  unpublish?.();
  unpublish = null;
});

function press(testID: string) {
  fireEvent.click(screen.getByTestId(testID));
}

function expectEntryList() {
  expect(screen.getByTestId("console-more-entries")).toBeTruthy();
}

describe("ConsoleMoreTab entry list", () => {
  it("lists files, git, hosts, history, search, schedules and settings in that order", () => {
    render(<ConsoleMoreTab />);
    const rows = screen.getAllByRole("button");
    expect(rows.map((row) => row.textContent)).toEqual([
      "文件",
      "Git",
      "主机",
      "历史",
      "搜索",
      "定时任务",
      "设置",
    ]);
  });

  it("opens search on the upper screen and stays on the entry list", () => {
    render(<ConsoleMoreTab />);
    press("console-more-entry-search");

    expect(useKeyboardShortcutsStore.getState().commandCenterOpen).toBe(true);
    expectEntryList();
  });

  it("opens settings on the upper screen and stays on the entry list", () => {
    render(<ConsoleMoreTab />);
    press("console-more-entry-settings");

    expect(spies.routerPush).toHaveBeenCalledWith("/settings");
    expectEntryList();
  });
});

describe("ConsoleMoreTab subpages", () => {
  it("opens the files page for the visible workspace and back returns to the list", () => {
    render(<ConsoleMoreTab />);
    press("console-more-entry-files");

    const explorer = screen.getByTestId("file-explorer-pane");
    expect(explorer.getAttribute("data-server")).toBe("host");
    expect(explorer.getAttribute("data-workspace")).toBe("ws");
    expect(explorer.getAttribute("data-root")).toBe("/work/thor");

    // The page hands the explorer's file taps to the upper screen's main pane.
    const openFile = spies.fileExplorer.at(-1)?.onOpenFile;
    expect(openFile).toBeTypeOf("function");
    act(() => openFile?.("src/a.ts"));
    expect(spies.openWorkspaceTargetAtLocation).toHaveBeenCalledWith({
      workspaceKey: "host:ws",
      target: { kind: "file", path: "src/a.ts" },
      location: "main",
    });

    press("console-more-back-files");
    expectEntryList();
  });

  it("opens the Git page and back returns to the list", () => {
    render(<ConsoleMoreTab />);
    press("console-more-entry-git");

    expect(screen.getByTestId("console-git-tab")).toBeTruthy();

    press("console-more-back-git");
    expectEntryList();
  });

  it("lists hosts and opens the chosen host's page on the upper screen", () => {
    render(<ConsoleMoreTab />);
    press("console-more-entry-hosts");

    expect(screen.getByTestId("console-more-host-host-a").textContent).toBe("Home");
    expect(screen.getByTestId("console-more-host-host-b").textContent).toBe("Office");

    press("console-more-host-host-b");
    expect(spies.openHostOverview).toHaveBeenCalledWith("host-b");
  });

  it("opens history without the upstream menu header and back returns to the list", () => {
    render(<ConsoleMoreTab />);
    press("console-more-entry-history");

    expect(screen.getByTestId("sessions-content")).toBeTruthy();
    expect(spies.sessionsHeader).toEqual([undefined]);

    press("console-more-back-history");
    expectEntryList();
    expect(screen.queryByTestId("sessions-content")).toBeNull();
  });

  it("opens schedules without the upstream menu header and back returns to the list", () => {
    render(<ConsoleMoreTab />);
    press("console-more-entry-schedules");

    expect(screen.getByTestId("schedules-content")).toBeTruthy();
    expect(spies.schedulesHeader).toEqual([undefined]);

    press("console-more-back-schedules");
    expectEntryList();
    expect(screen.queryByTestId("schedules-content")).toBeNull();
  });
});

describe("ConsoleMoreTab requested subpage", () => {
  it("opens the Git page directly when the store asks for it, and clears the request", () => {
    useConsoleTabStore.getState().setMoreSubpage("git");
    render(<ConsoleMoreTab />);

    expect(screen.getByTestId("console-git-tab")).toBeTruthy();
    expect(screen.queryByTestId("console-more-entries")).toBeNull();
    expect(useConsoleTabStore.getState().moreSubpage).toBeNull();

    // Leaving the page keeps the request consumed: the store is not re-armed.
    press("console-more-back-git");
    expectEntryList();
    expect(useConsoleTabStore.getState().moreSubpage).toBeNull();
  });

  it("shows the entry list when the store holds no request", () => {
    render(<ConsoleMoreTab />);
    expectEntryList();
    expect(screen.queryByTestId("console-git-tab")).toBeNull();
  });
});
