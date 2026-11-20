/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const revealSpy = vi.hoisted(() => vi.fn());
vi.mock("../../keys/lower-scroll-sink", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../keys/lower-scroll-sink")>()),
  useLowerScrollReveal: () => revealSpy,
}));

const LABELS: Record<string, string> = {
  "console.tabs.files": "文件",
  "console.tabs.git": "Git",
  "sidebar.actions.hosts": "主机",
  "sidebar.sections.sessions": "历史",
  "sidebar.sections.search": "搜索",
  "sidebar.sections.schedules": "定时任务",
  "sidebar.actions.settings": "设置",
  "common.actions.back": "返回",
  // THOR(browser): the browser tab's own entry (card P2-15).
  "console.browser.openUrl": "打开网址",
};

const HOSTS = [
  { serverId: "host-a", label: "Home" },
  { serverId: "host-b", label: "Office" },
];

const spies = vi.hoisted(() => ({
  openWorkspaceTargetAtLocation: vi.fn(),
  openHostOverview: vi.fn(),
  openSettingsRoot: vi.fn(),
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
  openSettingsRoot: () => spies.openSettingsRoot(),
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

vi.mock("./files-services", () => ({
  FilesServices: () => <div data-testid="files-services" />,
}));

// The Git page draws its own header (branch pill, card S-06), so this stand-in carries its back key.
vi.mock("../console-git-tab", () => ({
  ConsoleGitTab: ({ onBack }: { onBack: () => void }) => (
    <div data-testid="console-git-tab">
      <button type="button" data-testid="console-more-back-git" onClick={onBack} />
    </div>
  ),
}));

vi.mock("@/screens/sessions-screen", () => ({
  SessionsScreenContent: () => <div data-testid="sessions-content" />,
}));

vi.mock("@/screens/schedules-screen", () => ({
  SchedulesScreenContent: () => <div data-testid="schedules-content" />,
}));

vi.mock("@/stores/session-store-hooks", () => ({
  useWorkspaceDirectory: (serverId: string | null) => (serverId ? "/work/thor" : null),
}));

vi.mock("@/runtime/host-runtime", () => ({
  useHosts: () => HOSTS,
  useHostRuntimeConnectionStatus: () => "online",
  // THOR(p2-33b): the page's scroll sink reads the key context, whose module graph reaches the
  // runtime store (the plugin client state hands it a store) — it is only read when a connection
  // asks for it, which this test never does.
  getHostRuntimeStore: vi.fn(),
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
import { THOR_BOTTOM } from "../../shared/thor-ui";
import { ConsoleMoreTab } from "./more-tab";
import { ThorFocusScope } from "../../focus/thor-focus-scope";
import { thorFocus } from "../../focus/focus-store";

let unpublish: (() => void) | null = null;

beforeEach(() => {
  spies.openWorkspaceTargetAtLocation.mockClear();
  spies.openHostOverview.mockClear();
  spies.openSettingsRoot.mockClear();
  spies.fileExplorer.length = 0;
  useConsoleTabStore.getState().reset();
  useConsoleTabStore.getState().setActiveTab("more");
  useKeyboardShortcutsStore.getState().setCommandCenterOpen(false);
  unpublish = visibleWorkspaceStore.publish({
    selection: { serverId: "host", workspaceId: "ws" },
    ready: true,
  });
});

afterEach(() => {
  cleanup();
  thorFocus.reset();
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
  it("lists the entries row-first: Git, 文件 / 历史, 搜索 / 定时任务, 主机 / 设置, 打开网址", () => {
    render(<ConsoleMoreTab />);
    const rows = screen.getAllByRole("button");
    expect(rows.map((row) => row.textContent)).toEqual([
      "Git",
      "文件",
      "历史",
      "搜索",
      "定时任务",
      "主机",
      "设置",
      // THOR(browser): the browser tab's own entry closes the grid (card P2-15).
      "打开网址",
    ]);
  });

  it("draws every entry as a 64dp tile with no outline", () => {
    render(<ConsoleMoreTab />);
    for (const id of [
      "git",
      "files",
      "history",
      "search",
      "schedules",
      "hosts",
      "settings",
      "browserUrl",
    ]) {
      const tile = screen.getByTestId(`console-more-entry-${id}`);
      expect(parseFloat(tile.style.height)).toBe(THOR_BOTTOM.tileHeight);
      expect(tile.style.borderWidth).toBe("");
    }
  });

  it("starts the pad's cursor on Git, and A opens the page the tile opens (card S-12)", () => {
    render(
      <ThorFocusScope root>
        <ConsoleMoreTab />
      </ThorFocusScope>,
    );
    // The first press shows the cursor where the page says it starts.
    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe("console-more-entry-focus-git");
    act(() => thorFocus.activate());
    expect(screen.getByTestId("console-more-page-git")).toBeTruthy();
  });

  it("reveals a focused entry", () => {
    render(
      <ThorFocusScope root>
        <ConsoleMoreTab />
      </ThorFocusScope>,
    );
    act(() =>
      thorFocus.setRect("console-more-entry-focus-git", { x: 0, y: 900, width: 200, height: 64 }),
    );
    revealSpy.mockClear();
    act(() => thorFocus.move("down"));
    expect(revealSpy).toHaveBeenCalledWith(expect.objectContaining({ y: 900 }));
  });

  it("marks only the entries that leave this screen with the corner arrow", () => {
    render(<ConsoleMoreTab />);
    for (const id of ["search", "settings"]) {
      expect(screen.getByTestId(`console-more-entry-${id}-upper`)).toBeTruthy();
    }
    // THOR(browser): the address question stays on this screen, so it carries no corner arrow.
    for (const id of ["git", "files", "history", "schedules", "hosts", "browserUrl"]) {
      expect(screen.queryByTestId(`console-more-entry-${id}-upper`)).toBeNull();
    }
  });

  it("asks for an address on this screen and opens no tab by itself (card P2-15)", () => {
    render(<ConsoleMoreTab />);
    press("console-more-entry-browserUrl");

    expect(useConsoleTabStore.getState().urlPrompt).toBe(true);
    expect(useConsoleTabStore.getState().moreSubpage).toBeNull();
    expectEntryList();
  });

  it("opens search on the upper screen and stays on the entry list", () => {
    render(<ConsoleMoreTab />);
    press("console-more-entry-search");

    expect(useKeyboardShortcutsStore.getState().commandCenterOpen).toBe(true);
    expect(useConsoleTabStore.getState().moreSubpage).toBeNull();
    expectEntryList();
  });

  it("opens settings on the upper screen through the navigation helper and stays on the list", () => {
    render(<ConsoleMoreTab />);
    press("console-more-entry-settings");

    expect(spies.openSettingsRoot).toHaveBeenCalledTimes(1);
    expect(useConsoleTabStore.getState().moreSubpage).toBeNull();
    expectEntryList();
  });
});

describe("ConsoleMoreTab pages", () => {
  it("opens files for the visible workspace, records the page, and back returns to the list", () => {
    render(<ConsoleMoreTab />);
    press("console-more-entry-files");

    expect(useConsoleTabStore.getState().moreSubpage).toBe("files");
    const explorer = screen.getByTestId("file-explorer-pane");
    expect(explorer.getAttribute("data-server")).toBe("host");
    expect(explorer.getAttribute("data-workspace")).toBe("ws");
    expect(explorer.getAttribute("data-root")).toBe("/work/thor");
    // The running services that answer on an address sit above the tree (P2-09).
    expect(screen.getByTestId("files-services")).toBeTruthy();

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
    expect(useConsoleTabStore.getState().moreSubpage).toBeNull();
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

  it("opens history and back returns to the list", () => {
    render(<ConsoleMoreTab />);
    press("console-more-entry-history");

    expect(screen.getByTestId("sessions-content")).toBeTruthy();

    press("console-more-back-history");
    expectEntryList();
    expect(screen.queryByTestId("sessions-content")).toBeNull();
  });

  it("opens schedules and back returns to the list", () => {
    render(<ConsoleMoreTab />);
    press("console-more-entry-schedules");

    expect(screen.getByTestId("schedules-content")).toBeTruthy();

    press("console-more-back-schedules");
    expectEntryList();
    expect(screen.queryByTestId("schedules-content")).toBeNull();
  });
});

describe("ConsoleMoreTab page requested by the store", () => {
  it("opens the requested page directly and clears the request on back", () => {
    useConsoleTabStore.getState().setMoreSubpage("git");
    render(<ConsoleMoreTab />);

    expect(screen.getByTestId("console-git-tab")).toBeTruthy();
    expect(screen.queryByTestId("console-more-entries")).toBeNull();

    press("console-more-back-git");
    expect(useConsoleTabStore.getState().moreSubpage).toBeNull();
    expectEntryList();
  });

  it("entering the tab from the tab bar shows the list, not the last page", () => {
    useConsoleTabStore.getState().setMoreSubpage("git");
    act(() => useConsoleTabStore.getState().setActiveTab("more"));

    render(<ConsoleMoreTab />);
    expectEntryList();
    expect(screen.queryByTestId("console-git-tab")).toBeNull();
  });

  it("renders the list, not an empty page, when the request names an upper-screen surface", () => {
    for (const page of ["search", "settings"] as const) {
      useConsoleTabStore.getState().setMoreSubpage(page);
      render(<ConsoleMoreTab />);

      expectEntryList();
      expect(screen.queryByTestId(`console-more-page-${page}`)).toBeNull();
      cleanup();
    }
  });
});
