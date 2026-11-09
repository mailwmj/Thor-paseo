/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The picker's rows are the sidebar's workspace rows: this suite cares about which workspaces it
// offers and what a press reports, not about the row chrome. Those hooks reach contexts the bottom
// screen does not mount in this environment, so they are stubbed by name.
vi.mock("@/contexts/toast-context", () => ({
  useToast: () => ({ show: vi.fn(), error: vi.fn(), copied: vi.fn() }),
}));

vi.mock("@/hooks/use-shortcut-keys", () => ({
  useShortcutKeys: () => ({}),
}));

vi.mock("@/hooks/use-keyboard-action-handler", () => ({
  useKeyboardActionHandler: () => {},
}));

vi.mock("@/hooks/use-settings", () => ({
  useSettings: (selector?: (settings: Record<string, unknown>) => unknown) => {
    const settings = { openInSidePane: { explorerChanges: false } };
    return selector ? selector(settings) : settings;
  },
  useAppSettings: () => ({ settings: {}, isPending: false, error: null }),
}));

vi.mock("@/components/sidebar/workspace-trailing", () => ({
  SidebarWorkspaceTrailingContent: () => null,
  hasSidebarWorkspaceTrailing: () => false,
  useSidebarWorkspaceTrailing: () => ({ renderAction: () => null, renderBadge: () => null }),
}));

vi.mock("@/components/workspace-rename-modal", () => ({
  WorkspaceRenameModal: () => null,
}));

vi.mock("@/contexts/toast-api-context", () => ({
  useToast: () => ({ show: vi.fn(), error: vi.fn(), copied: vi.fn() }),
}));

vi.mock("@/hooks/use-keyboard-shortcut-overrides", () => ({
  useKeyboardShortcutOverrides: () => ({ overrides: {} }),
}));

vi.mock("@/keyboard/keyboard-action-dispatcher-context", () => ({
  useKeyboardActionDispatcher: () => ({ dispatch: vi.fn() }),
}));

vi.mock("react-native-draggable-flatlist", () => ({
  NestableScrollContainer: ({ children }: { children: React.ReactNode }) => children,
  NestableDraggableFlatList: () => null,
  ScaleDecorator: ({ children }: { children: React.ReactNode }) => children,
  OpacityDecorator: ({ children }: { children: React.ReactNode }) => children,
  ShadowDecorator: ({ children }: { children: React.ReactNode }) => children,
  useDraggableFlatListContext: () => ({ activeKey: null }),
}));

vi.mock("react-i18next", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    useTranslation: () => ({
      t: (key: string, options?: { workspaceName?: string; agent?: string }) =>
        ({
          "console.newAgent.chooseWorkspace": "选择工作区",
          "agentList.fallbackTitle": "新会话",
        })[key] ??
        options?.workspaceName ??
        key,
    }),
  };
});

import type { ConsoleProjectItem } from "./workspaces-model";
import { createSidebarWorkspaceEntry } from "@/hooks/sidebar-workspaces-view-model";
import type { WorkspaceDescriptor } from "@/stores/session-store";

function mockWorkspaceDescriptor(
  id: string,
  name: string,
  projectId: string,
  projectDisplayName: string,
): WorkspaceDescriptor {
  return {
    id,
    name,
    projectId,
    projectDisplayName,
    projectRootPath: `/repo/${projectId}`,
    workspaceDirectory: `/repo/${projectId}/${id}`,
    projectKind: "git",
    workspaceKind: "local_checkout",
    status: "done",
    statusEnteredAt: null,
    archivingAt: null,
    diffStat: null,
    scripts: [],
    createdAt: null,
    lastUserMessageAt: null,
  };
}

function project(
  id: string,
  displayName: string,
  workspaces: [string, string][],
): ConsoleProjectItem {
  return {
    id,
    displayName,
    bucket: "done",
    agentCount: 0,
    workspaces: workspaces.map(([workspaceId, name]) => {
      const entry = createSidebarWorkspaceEntry({
        serverId: "srv-1",
        workspace: mockWorkspaceDescriptor(workspaceId, name, id, displayName),
      });
      return {
        workspace: entry,
        serverId: entry.serverId,
        workspaceId: entry.workspaceId,
        workspaceKey: entry.workspaceKey,
        bucket: entry.statusBucket,
        isSelected: false,
        agents: [],
      };
    }),
  };
}

const modelData = vi.hoisted(() => ({
  current: {
    projects: [] as ConsoleProjectItem[],
    totalProjects: 0,
    totalWorkspaces: 0,
    totalAgents: 0,
    focusedTarget: null,
  },
}));

vi.mock("./workspaces-model", async (importOriginal) => {
  const actual = (await importOriginal()) as typeof import("./workspaces-model");
  return { ...actual, useConsoleWorkspacesModel: () => modelData.current };
});

vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

if (typeof Element !== "undefined" && !Element.prototype.animate) {
  Element.prototype.animate = () => ({ startTime: 0, cancel: () => {} }) as unknown as Animation;
}

import { ConsoleNewAgentPicker } from "./new-agent-picker";

describe("ConsoleNewAgentPicker", () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    container?.remove();
    container = null;
    root = null;
  });

  it("offers every workspace of every project", () => {
    modelData.current = {
      projects: [
        project("proj-1", "PaseoCore", [
          ["ws-1", "main"],
          ["ws-2", "feature-x"],
        ]),
        project("proj-2", "Thor", [["ws-3", "main"]]),
      ],
      totalProjects: 2,
      totalWorkspaces: 3,
      totalAgents: 0,
      focusedTarget: null,
    };

    act(() => {
      root?.render(<ConsoleNewAgentPicker onSelect={vi.fn()} onClose={vi.fn()} />);
    });

    expect(
      container?.querySelector('[data-testid="console-new-agent-picker-title"]')?.textContent,
    ).toBe("选择工作区");
    expect(
      container?.querySelector('[data-testid="console-new-agent-project-proj-1"]'),
    ).not.toBeNull();
    expect(
      container?.querySelector('[data-testid="console-new-agent-project-proj-2"]'),
    ).not.toBeNull();
    expect(container?.textContent).toContain("PaseoCore");
    expect(container?.textContent).toContain("feature-x");
    expect(container?.textContent).toContain("Thor");
  });

  it("reports the workspace that was pressed", () => {
    modelData.current = {
      projects: [
        project("proj-1", "PaseoCore", [
          ["ws-1", "main"],
          ["ws-2", "feature-x"],
        ]),
      ],
      totalProjects: 1,
      totalWorkspaces: 2,
      totalAgents: 0,
      focusedTarget: null,
    };
    const onSelect = vi.fn();

    act(() => {
      root?.render(<ConsoleNewAgentPicker onSelect={onSelect} onClose={vi.fn()} />);
    });

    const rows = container?.querySelectorAll('[role="button"]');
    // Every workspace is a row; the header's back button is one too.
    expect(rows?.length).toBeGreaterThanOrEqual(3);
    const featureRow = Array.from(rows ?? []).find((row) => row.textContent?.includes("feature-x"));
    act(() => {
      featureRow?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(onSelect).toHaveBeenCalledWith({ serverId: "srv-1", workspaceId: "ws-2" });
  });

  it("closes on back without choosing anything", () => {
    modelData.current = {
      projects: [project("proj-1", "PaseoCore", [["ws-1", "main"]])],
      totalProjects: 1,
      totalWorkspaces: 1,
      totalAgents: 0,
      focusedTarget: null,
    };
    const onSelect = vi.fn();
    const onClose = vi.fn();

    act(() => {
      root?.render(<ConsoleNewAgentPicker onSelect={onSelect} onClose={onClose} />);
    });

    act(() => {
      container
        ?.querySelector('[data-testid="console-new-agent-picker-back"]')
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("renders an empty list with no copy when there is no workspace at all", () => {
    modelData.current = {
      projects: [],
      totalProjects: 0,
      totalWorkspaces: 0,
      totalAgents: 0,
      focusedTarget: null,
    };

    act(() => {
      root?.render(<ConsoleNewAgentPicker onSelect={vi.fn()} onClose={vi.fn()} />);
    });

    const empty = container?.querySelector('[data-testid="console-new-agent-picker-empty"]');
    expect(empty).not.toBeNull();
    expect(empty?.textContent).toBe("");
  });
});
