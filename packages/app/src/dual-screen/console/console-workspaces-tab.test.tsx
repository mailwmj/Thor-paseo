/**
 * @vitest-environment jsdom
 */
import React, { act, useCallback, useMemo } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Pressable } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  SidebarScrollNode,
  SidebarScrollRegion,
} from "@/components/sidebar/sidebar-row-focus";

const navigateToWorkspaceMock = vi.fn();
vi.mock("@/stores/navigation-active-workspace-store", () => ({
  navigateToWorkspace: (args: unknown) => navigateToWorkspaceMock(args),
}));

// UX-11 B: a pressed row opens the workspace's most recently active agent here; that ranking is
// `latest-agent.ts`'s own suite, so this suite drives which id it answers.
let latestTopLevelAgentId: string | null = "ag-7";
vi.mock("@/workspace-tabs/latest-agent", () => ({
  latestTopLevelAgentId: () => latestTopLevelAgentId,
}));

const openBottomConversationMock = vi.fn();
vi.mock("@/dual-screen/console/conversation/open-conversation", () => ({
  openBottomConversation: (args: unknown) => openBottomConversationMock(args),
}));

vi.mock("@/components/sidebar/display-preferences/menu", () => ({
  SidebarDisplayPreferencesMenu: () => <span data-testid="display-preferences" />,
}));

// The sidebar's data layer is upstream's own suite; this suite pins down what the tab asks it for
// and what the tab hands back to it.
const modelProps = vi.hoisted(() => ({
  current: null as Record<string, unknown> | null,
}));

vi.mock("@/components/sidebar/sidebar-model", () => ({
  SidebarModelProvider: (props: { children: React.ReactNode }) => props.children,
  useSidebarModel: () => modelProps.current,
}));

interface RecordedListProps {
  projects: { viewKey: string }[];
  pinnedWorkspaceEntries: unknown[];
  groupMode: string;
  collapsedProjectKeys: ReadonlySet<string>;
  workspacePressOverride?: (workspace: unknown) => void;
  useRowFocus?: (input: { id: string; onActivate: () => void }) => {
    ref: React.RefObject<unknown>;
    onLayout: () => void;
    focused: boolean;
  };
  scrollRegion?: SidebarScrollRegion;
  listHeaderComponent?: React.ReactElement;
  projectMenuExtraItems?: (input: {
    projectViewKey: string;
    onNewWorkspace: () => void;
  }) => React.ReactElement | null;
  registerRowMenu?: (focusId: string, open: () => void) => () => void;
}

const listProps = vi.hoisted(() => ({ current: null as RecordedListProps | null }));

/**
 * Stands in for `SidebarWorkspaceList`: it records the props the tab passes and drives the two
 * contracts the tab owns — the row's press and the row's cursor — the way a real row does.
 */
vi.mock("@/components/sidebar-workspace-list", () => ({
  SidebarWorkspaceList: (props: RecordedListProps) => {
    listProps.current = props;
    const rows = props.projects.map((project) => project.viewKey);
    return (
      <div data-testid="sidebar-workspace-list">
        {props.listHeaderComponent}
        {rows.map((viewKey) => (
          <FakeRow key={viewKey} viewKey={viewKey} props={props} />
        ))}
      </div>
    );
  },
}));

function FakeRow({ viewKey, props }: { viewKey: string; props: RecordedListProps }) {
  const workspace = useMemo(
    () => ({
      serverId: "srv-1",
      workspaceId: `ws-${viewKey}`,
      workspaceKey: `srv-1:ws-${viewKey}`,
    }),
    [viewKey],
  );
  const press = useCallback(() => props.workspacePressOverride?.(workspace), [props, workspace]);
  const focus = props.useRowFocus?.({
    id: `workspace-row:${workspace.workspaceKey}`,
    onActivate: press,
  });
  return (
    <Pressable
      ref={focus?.ref as never}
      accessibilityRole="button"
      onPress={press}
      testID={`fake-workspace-row-${workspace.workspaceKey}`}
    >
      {workspace.workspaceKey}
    </Pressable>
  );
}

vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

import { thorFocus } from "../focus/focus-store";
import { ThorFocusScope } from "../focus/thor-focus-scope";
import {
  ConsoleWorkspacesTab,
  consoleRowFocusId,
  isTouchOnlyRowControl,
} from "./console-workspaces-tab";
import { sidebarRowFocusId } from "@/components/sidebar/sidebar-row-focus";
import { openThorRowMenu } from "./row-menu";

function setModel(patch: Record<string, unknown> = {}) {
  modelProps.current = {
    workspaceGroups: [],
    projectIconTargets: [],
    pinnedGroups: { pinnedChats: [], unpinnedProjects: [] },
    pinnedWorkspaceEntries: [],
    projects: [{ viewKey: "project-a" }],
    hasProjectsBeforeFilter: true,
    resolvedProjectFilters: [],
    workspaceEntriesByKey: new Map(),
    collapsedProjectKeys: new Set<string>(),
    toggleProjectCollapsed: vi.fn(),
    shortcutModel: { shortcutTargets: [], shortcutIndexByWorkspaceKey: new Map() },
    groupMode: "project",
    ...patch,
  };
}

describe("ConsoleWorkspacesTab", () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  beforeEach(() => {
    navigateToWorkspaceMock.mockClear();
    openBottomConversationMock.mockClear();
    latestTopLevelAgentId = "ag-7";
    listProps.current = null;
    thorFocus.reset();
    setModel();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    thorFocus.reset();
    container?.remove();
    container = null;
    root = null;
  });

  it("draws the sidebar's own list with the model's tree", () => {
    const collapsedProjectKeys = new Set(["project-a"]);
    setModel({ collapsedProjectKeys });

    act(() => {
      root?.render(<ConsoleWorkspacesTab />);
    });

    expect(listProps.current?.projects.map((project) => project.viewKey)).toEqual(["project-a"]);
    expect(listProps.current?.collapsedProjectKeys).toBe(collapsedProjectKeys);
    expect(listProps.current?.groupMode).toBe("project");
    // The display menu is the list's header, exactly where the sidebar puts it.
    expect(container?.querySelector('[data-testid="display-preferences"]')).not.toBeNull();
  });

  it("opens a pressed workspace's most recent agent on this screen, not on the upper one", () => {
    act(() => {
      root?.render(<ConsoleWorkspacesTab />);
    });

    act(() => {
      container
        ?.querySelector('[data-testid="fake-workspace-row-srv-1:ws-project-a"]')
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(openBottomConversationMock).toHaveBeenCalledWith({
      serverId: "srv-1",
      agentId: "ag-7",
      workspaceId: "ws-project-a",
    });
    expect(navigateToWorkspaceMock).not.toHaveBeenCalled();
  });

  it("offers the project's + as an item of that row's menu (P2-30)", () => {
    act(() => {
      root?.render(<ConsoleWorkspacesTab />);
    });

    const buildExtraItem = listProps.current?.projectMenuExtraItems;
    expect(buildExtraItem).toBeDefined();
    const openNewWorkspace = vi.fn();
    const item = buildExtraItem?.({
      projectViewKey: "project-a",
      onNewWorkspace: openNewWorkspace,
    });
    // The same press the "+" runs, not a copy of it.
    const props = item?.props as { onSelect?: () => void; testID?: string } | undefined;
    expect(props?.onSelect).toBe(openNewWorkspace);
    expect(props?.testID).toBe("console-project-new-workspace-project-a");
  });

  it("keeps a row's + and ⋮ out of the cursor, and the rows themselves in it (P2-30)", () => {
    // ← → switch tabs now, so the cross never walks sideways onto these two: the pad reaches the
    // row's menu through a long press instead.
    expect(isTouchOnlyRowControl(sidebarRowFocusId.projectNewWorkspace("p"))).toBe(true);
    expect(isTouchOnlyRowControl(sidebarRowFocusId.projectMenu("p"))).toBe(true);
    expect(isTouchOnlyRowControl(sidebarRowFocusId.workspaceMenu("ws"))).toBe(true);
    expect(isTouchOnlyRowControl(sidebarRowFocusId.projectRow("p"))).toBe(false);
    expect(isTouchOnlyRowControl(sidebarRowFocusId.workspaceRow("ws"))).toBe(false);
  });

  it("opens a project row's menu from the pad's long press of A (P2-30)", () => {
    act(() => {
      root?.render(<ConsoleWorkspacesTab />);
    });

    const register = listProps.current?.registerRowMenu;
    expect(register).toBeDefined();
    const open = vi.fn();
    const unregister = register?.("project-row:project-a", open) ?? (() => {});
    // A hold reads the cursor's id, which the surface namespace adds.
    expect(openThorRowMenu(consoleRowFocusId("project-row:project-a"))).toBe(true);
    expect(open).toHaveBeenCalledTimes(1);
    unregister();
    expect(openThorRowMenu(consoleRowFocusId("project-row:project-a"))).toBe(false);
  });

  it("only moves the upper screen when the workspace has no agent to open", () => {
    latestTopLevelAgentId = null;

    act(() => {
      root?.render(<ConsoleWorkspacesTab />);
    });

    act(() => {
      container
        ?.querySelector('[data-testid="fake-workspace-row-srv-1:ws-project-a"]')
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(openBottomConversationMock).not.toHaveBeenCalled();
    expect(navigateToWorkspaceMock).toHaveBeenCalledWith({
      serverId: "srv-1",
      workspaceId: "ws-project-a",
    });
  });

  it("registers the rows as this screen's cursor stops, under their own prefix", () => {
    act(() => {
      root?.render(
        <ThorFocusScope root>
          <ConsoleWorkspacesTab />
        </ThorFocusScope>,
      );
    });

    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe(
      consoleRowFocusId("workspace-row:srv-1:ws-project-a"),
    );

    act(() => thorFocus.activate());
    expect(openBottomConversationMock).toHaveBeenCalledWith({
      serverId: "srv-1",
      agentId: "ag-7",
      workspaceId: "ws-project-a",
    });
  });

  it("hands the list a scroll region, so a row past the fold can be revealed", () => {
    act(() => {
      root?.render(
        <ThorFocusScope root>
          <ConsoleWorkspacesTab />
        </ThorFocusScope>,
      );
    });

    // The list attaches these to its own `ScrollView`; the reveal's arithmetic is the hook's own
    // suite's, and this pins the tab handing them over at all.
    const region = listProps.current?.scrollRegion;
    expect(region?.setNode).toBeTypeOf("function");
    expect(region?.onLayout).toBeTypeOf("function");
    expect(region?.onScroll).toBeTypeOf("function");
    expect(region?.onContentSizeChange).toBeTypeOf("function");

    const scrollTo = vi.fn();
    const node: SidebarScrollNode = { scrollTo };
    act(() => {
      region?.setNode(node);
    });
    act(() => {
      region?.onScroll({ nativeEvent: { contentOffset: { y: 0 } } });
    });

    const rowId = consoleRowFocusId("workspace-row:srv-1:ws-project-a");
    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe(rowId);
    // jsdom measures every view as a zero box, so no row is ever past the fold here: the reveal is
    // wired and stays quiet, which is what a list with nothing to reveal does.
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("is a blank page when there is nothing to list", () => {
    setModel({ projects: [], hasProjectsBeforeFilter: false });

    act(() => {
      root?.render(<ConsoleWorkspacesTab />);
    });

    const page = container?.querySelector('[data-testid="console-tab-content-workspaces"]');
    expect(page).not.toBeNull();
    expect(page?.textContent).toBe("");
  });
});
