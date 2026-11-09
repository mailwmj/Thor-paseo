/**
 * @vitest-environment jsdom
 *
 * UX-v2 card S-05: the lower screen's "More → Files" page. The explorer's toolbar row is gone and
 * its commands live in the header's "⋯" menu, so this pins the two halves of that bargain: the
 * page asks the pane to hide the row, and it hands the pane's published commands to the menu rows.
 */
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FileExplorerToolbarCommands } from "@/components/file-explorer-pane";

const state = vi.hoisted(() => ({
  commands: null as FileExplorerToolbarCommands | null,
  paneProps: [] as Record<string, unknown>[],
}));

const noop = () => {};

vi.mock("@/components/file-explorer-pane", () => ({
  FileExplorerPane: (props: Record<string, unknown>) => {
    const published = state.commands;
    state.paneProps.push(props);
    const publish = props.onToolbarCommandsChange as
      | ((next: FileExplorerToolbarCommands | null) => void)
      | undefined;
    React.useEffect(() => {
      publish?.(published);
    }, [publish, published]);
    return <div data-testid="file-explorer-pane" />;
  },
}));

vi.mock("./files-services", () => ({
  FilesServices: () => <div data-testid="files-services" />,
}));

vi.mock("@/stores/session-store-hooks", () => ({
  useWorkspaceDirectory: () => "/work/thor",
}));

vi.mock("@/workspace-tabs/open-beside", () => ({
  openWorkspaceTargetAtLocation: () => {},
}));

// The menu engine has its own tests; here the surface is flattened so a row's action can be pressed.
vi.mock("@/components/ui/dropdown-menu", () => ({
  DropdownMenu: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DropdownMenuContent: ({
    children,
    pages,
    testID,
  }: {
    children: React.ReactNode;
    pages?: readonly { id: string; content: React.ReactNode }[];
    testID?: string;
  }) => (
    <div data-testid={testID}>
      {children}
      {pages?.map((page) => (
        <div key={page.id} data-testid={`page-${page.id}`}>
          {page.content}
        </div>
      ))}
    </div>
  ),
  DropdownMenuItem: ({
    children,
    testID,
    selected,
    disabled,
    onSelect,
  }: {
    children: React.ReactNode;
    testID?: string;
    selected?: boolean;
    disabled?: boolean;
    onSelect?: () => void;
  }) => (
    <button
      type="button"
      data-testid={testID}
      data-selected={selected ? "true" : "false"}
      aria-disabled={disabled ? "true" : "false"}
      onClick={onSelect}
    >
      {children}
    </button>
  ),
  DropdownMenuSubTrigger: ({ children, value }: { children: React.ReactNode; value?: string }) => (
    <div data-testid="menu-sort-trigger">
      {children}
      <span>{value}</span>
    </div>
  ),
}));

vi.mock("react-i18next", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    useTranslation: () => ({
      t: (key: string) => LABELS[key] ?? key,
    }),
  };
});

const LABELS: Record<string, string> = {
  "console.tabs.files": "文件",
  "console.files.sortBy": "排序方式",
  "console.files.moreActions": "文件操作",
  "workspace.fileExplorer.sort.name": "名称",
  "workspace.fileExplorer.sort.modified": "修改时间",
  "workspace.fileExplorer.sort.size": "大小",
  "workspace.fileActions.newFile": "新建文件",
  "workspace.fileActions.newFolder": "新建文件夹",
  "workspace.fileExplorer.actions.showHiddenFiles": "显示隐藏文件",
  "workspace.fileExplorer.actions.refresh": "刷新",
  "common.actions.back": "返回",
};

import { visibleWorkspaceStore } from "../../shared/visible-workspace";
import { MoreFilesPage } from "./files-page";

let unpublish: (() => void) | null = null;

function buildCommands(overrides: Partial<FileExplorerToolbarCommands> = {}): {
  commands: FileExplorerToolbarCommands;
  spies: Record<string, ReturnType<typeof vi.fn>>;
} {
  const spies = {
    setSortOption: vi.fn(),
    toggleHiddenFiles: vi.fn(),
    createFile: vi.fn(),
    createFolder: vi.fn(),
    refresh: vi.fn(),
  };
  return {
    spies,
    commands: {
      sortOption: "name",
      showHiddenFiles: false,
      canCreateEntry: true,
      isRefreshing: false,
      ...spies,
      ...overrides,
    },
  };
}

beforeEach(() => {
  state.commands = null;
  state.paneProps.length = 0;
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

describe("MoreFilesPage", () => {
  it("hides the explorer toolbar row and puts its commands in the header", () => {
    state.commands = buildCommands().commands;
    render(<MoreFilesPage onBack={noop} />);

    expect(state.paneProps.at(-1)).toMatchObject({
      serverId: "host",
      workspaceId: "ws",
      workspaceRoot: "/work/thor",
      toolbar: "hidden",
    });
    expect(state.paneProps.at(-1)?.onToolbarCommandsChange).toBeTypeOf("function");
    expect(screen.getByTestId("console-more-files-menu")).toBeTruthy();
    expect(screen.getByTestId("console-more-back-files")).toBeTruthy();
    expect(screen.getByTestId("files-services")).toBeTruthy();
  });

  it("runs the pane's commands from the menu rows", () => {
    const built = buildCommands();
    state.commands = built.commands;
    const { spies } = built;
    render(<MoreFilesPage onBack={noop} />);

    fireEvent.click(screen.getByTestId("console-files-new-file"));
    fireEvent.click(screen.getByTestId("console-files-new-folder"));
    fireEvent.click(screen.getByTestId("console-files-hidden-toggle"));
    fireEvent.click(screen.getByTestId("console-files-refresh"));
    fireEvent.click(screen.getByTestId("console-files-sort-modified"));

    expect(spies.createFile).toHaveBeenCalledTimes(1);
    expect(spies.createFolder).toHaveBeenCalledTimes(1);
    expect(spies.toggleHiddenFiles).toHaveBeenCalledTimes(1);
    expect(spies.refresh).toHaveBeenCalledTimes(1);
    expect(spies.setSortOption).toHaveBeenCalledWith("modified");
  });

  it("shows the current sort key on the row and ticks the option in use", () => {
    state.commands = buildCommands({ sortOption: "size" }).commands;
    render(<MoreFilesPage onBack={noop} />);

    expect(screen.getByTestId("menu-sort-trigger").textContent).toContain("大小");
    expect(screen.getByTestId("console-files-sort-size").getAttribute("data-selected")).toBe(
      "true",
    );
    expect(screen.getByTestId("console-files-sort-name").getAttribute("data-selected")).toBe(
      "false",
    );
  });

  it("ticks the hidden-files row only while hidden files are shown", () => {
    state.commands = buildCommands({ showHiddenFiles: true }).commands;
    render(<MoreFilesPage onBack={noop} />);
    expect(screen.getByTestId("console-files-hidden-toggle").getAttribute("data-selected")).toBe(
      "true",
    );
  });

  it("disables the rows that cannot act yet", () => {
    render(<MoreFilesPage onBack={noop} />);
    for (const id of [
      "console-files-new-file",
      "console-files-new-folder",
      "console-files-hidden-toggle",
      "console-files-refresh",
    ]) {
      expect(screen.getByTestId(id).getAttribute("aria-disabled")).toBe("true");
    }
  });

  it("refreshes only when the explorer is not already refreshing", () => {
    state.commands = buildCommands({ isRefreshing: true }).commands;
    render(<MoreFilesPage onBack={noop} />);
    expect(screen.getByTestId("console-files-refresh").getAttribute("aria-disabled")).toBe("true");
  });

  it("reports the back press", () => {
    const onBack = vi.fn();
    state.commands = buildCommands().commands;
    render(<MoreFilesPage onBack={onBack} />);
    act(() => {
      fireEvent.click(screen.getByTestId("console-more-back-files"));
    });
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
