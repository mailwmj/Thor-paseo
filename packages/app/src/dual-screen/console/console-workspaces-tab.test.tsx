/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const navigateToAgentMock = vi.fn();
vi.mock("@/utils/navigate-to-agent", () => ({
  navigateToAgent: (args: unknown) => navigateToAgentMock(args),
}));

const navigateToWorkspaceMock = vi.fn();
vi.mock("@/stores/navigation-active-workspace-store", () => ({
  navigateToWorkspace: (args: unknown) => navigateToWorkspaceMock(args),
}));

const openPreferredWorkspaceTargetMock = vi.fn();
vi.mock("@/workspace-tabs/open-beside", () => ({
  openPreferredWorkspaceTarget: (args: unknown) => openPreferredWorkspaceTargetMock(args),
}));

// THOR(p2-29): a workspace row opens the workspace's most recently active top-level agent; that
// ranking is `latest-agent.ts`'s own suite, so this suite drives which id it answers.
let latestTopLevelAgentId: string | null = "ag-7";
vi.mock("@/workspace-tabs/latest-agent", () => ({
  latestTopLevelAgentId: () => latestTopLevelAgentId,
}));

// P2-27: an agent row opens the lower conversation; where that lands is that module's suite.
const openBottomConversationMock = vi.fn();
vi.mock("@/dual-screen/console/conversation/open-conversation", () => ({
  openBottomConversation: (args: unknown) => openBottomConversationMock(args),
}));

vi.mock("@/contexts/toast-context", () => ({
  useToast: () => ({ show: vi.fn(), error: vi.fn(), copied: vi.fn() }),
}));

vi.mock("@/contexts/toast-api-context", () => ({
  useToast: () => ({ show: vi.fn(), error: vi.fn(), copied: vi.fn() }),
}));

vi.mock("@/hooks/use-shortcut-keys", () => ({
  useShortcutKeys: () => ({}),
}));

vi.mock("@/hooks/use-keyboard-shortcut-overrides", () => ({
  useKeyboardShortcutOverrides: () => ({ overrides: {} }),
}));

vi.mock("@/hooks/use-keyboard-action-handler", () => ({
  useKeyboardActionHandler: () => {},
}));

vi.mock("@/keyboard/keyboard-action-dispatcher-context", () => ({
  useKeyboardActionDispatcher: () => ({ dispatch: vi.fn() }),
}));

vi.mock("@/hooks/use-settings", () => ({
  useSettings: (selector?: (settings: Record<string, unknown>) => unknown) => {
    const settings = { openInSidePane: { explorerChanges: false } };
    return selector ? selector(settings) : settings;
  },
  useAppSettings: () => ({
    settings: {},
    isPending: false,
    error: null,
  }),
}));

vi.mock("@/components/sidebar/workspace-trailing", () => ({
  SidebarWorkspaceTrailingContent: () => null,
  hasSidebarWorkspaceTrailing: () => false,
  useSidebarWorkspaceTrailing: () => ({
    renderAction: () => null,
    renderBadge: () => null,
  }),
}));

vi.mock("@/components/workspace-rename-modal", () => ({
  WorkspaceRenameModal: () => null,
}));

vi.mock("@/panels/agent-facts-line", () => ({
  useAgentFactsLine: () => "Claude 3.5 Sonnet",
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
      t: (key: string, defaultValue?: string) =>
        ({
          "sidebar.statusBucket.needsInput": "需要输入",
          "sidebar.statusBucket.failed": "失败",
          "sidebar.statusBucket.readyToReview": "待查看",
          "sidebar.statusBucket.inProgress": "运行中",
          "sidebar.statusBucket.idle": "已完成",
          "subagents.providerBadge": "Subagent",
        })[key] ??
        defaultValue ??
        key,
    }),
  };
});

vi.mock("@/components/provider-icons", () => ({
  useProviderIcon: () => () => <span data-testid="provider-icon" />,
}));

import type { ConsoleFocusedTarget, ConsoleProjectItem } from "./workspaces-model";
import type { Agent, WorkspaceDescriptor } from "@/stores/session-store";
import { DRAFT_CAPABILITIES } from "@/composer/draft/timeline";
import { TURN_LIVENESS_IDLE } from "@/timeline/turn-liveness";
import type { AgentProvider } from "@getpaseo/protocol/agent-types";
import { createSidebarWorkspaceEntry } from "@/hooks/sidebar-workspaces-view-model";
import type { SubagentRow } from "@/subagents/select";

function mockWorkspaceDescriptor(id: string, name: string): WorkspaceDescriptor {
  return {
    id,
    name,
    projectId: "proj-1",
    projectDisplayName: "PaseoCore",
    projectRootPath: "/repo/p1",
    workspaceDirectory: `/repo/ws/${id}`,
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

function mockAgent(id: string, title: string, provider: AgentProvider = "claude"): Agent {
  return {
    serverId: "srv-1",
    id,
    provider,
    status: "idle",
    turn: TURN_LIVENESS_IDLE,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastUserMessageAt: null,
    lastActivityAt: new Date(),
    capabilities: DRAFT_CAPABILITIES,
    currentModeId: null,
    availableModes: [],
    pendingPermissions: [],
    persistence: null,
    title,
    cwd: "/repo",
    model: null,
    parentAgentId: null,
    labels: {},
  };
}

const mockModelData = vi.hoisted(() => ({
  current: {
    projects: [] as ConsoleProjectItem[],
    totalProjects: 0,
    totalWorkspaces: 0,
    totalAgents: 0,
    focusedTarget: null as ConsoleFocusedTarget | null,
  },
}));

vi.mock("./workspaces-model", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./workspaces-model")>();
  return {
    ...actual,
    useConsoleWorkspacesModel: () => mockModelData.current,
  };
});

vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

if (typeof Element !== "undefined" && !Element.prototype.animate) {
  Element.prototype.animate = () => ({ startTime: 0, cancel: () => {} }) as unknown as Animation;
}

import { ConsoleWorkspacesTab } from "./console-workspaces-tab";

describe("ConsoleWorkspacesTab", () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  beforeEach(() => {
    navigateToAgentMock.mockClear();
    navigateToWorkspaceMock.mockClear();
    openPreferredWorkspaceTargetMock.mockClear();
    openBottomConversationMock.mockClear();
    latestTopLevelAgentId = "ag-7";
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

  it("renders empty state when no projects/workspaces exist", () => {
    mockModelData.current = {
      projects: [],
      totalProjects: 0,
      totalWorkspaces: 0,
      totalAgents: 0,
      focusedTarget: null,
    };

    act(() => {
      root?.render(<ConsoleWorkspacesTab />);
    });

    const empty = container?.querySelector('[data-testid="console-tab-content-workspaces"]');
    expect(empty).not.toBeNull();
  });

  it("renders projects, workspaces, agents, and subagents with status badges", () => {
    const rawWs = mockWorkspaceDescriptor("ws-1", "main");
    const wsEntry = createSidebarWorkspaceEntry({ serverId: "srv-1", workspace: rawWs });

    const paseoSubagent: SubagentRow = {
      kind: "paseo",
      id: "sub-1",
      address: { serverId: "srv-1", agentId: "sub-1" },
      provider: "claude",
      title: "Researcher",
      description: null,
      subtitle: null,
      status: "running",
      turn: TURN_LIVENESS_IDLE,
      requiresAttention: false,
      createdAt: new Date(),
    };

    const providerSubagent: SubagentRow = {
      kind: "provider",
      id: "prov-1",
      parentAgentId: "ag-1",
      provider: "claude",
      title: "File Search",
      description: "Searching",
      subtitle: "Search provider",
      status: "running",
      requiresAttention: false,
      createdAt: new Date(),
    };

    mockModelData.current = {
      totalProjects: 1,
      totalWorkspaces: 1,
      totalAgents: 1,
      focusedTarget: {
        kind: "agent",
        serverId: "srv-1",
        workspaceId: "ws-1",
        agentId: "ag-1",
      },
      projects: [
        {
          id: "proj-1",
          displayName: "PaseoCore",
          agentCount: 1,
          bucket: "needs_input",
          workspaces: [
            {
              serverId: "srv-1",
              workspaceKey: "srv-1:ws-1",
              workspaceId: "ws-1",
              workspace: wsEntry,
              bucket: "needs_input",
              isSelected: true,
              agents: [
                {
                  serverId: "srv-1",
                  workspaceId: "ws-1",
                  bucket: "needs_input",
                  isActive: true,
                  agent: mockAgent("ag-1", "Feature Agent"),
                  subagents: [paseoSubagent, providerSubagent],
                },
              ],
            },
          ],
        },
      ],
    };

    act(() => {
      root?.render(<ConsoleWorkspacesTab />);
    });

    // Check project header
    const projectHeader = container?.querySelector('[data-testid="console-project-header-proj-1"]');
    expect(projectHeader).not.toBeNull();
    expect(projectHeader?.textContent).toContain("PaseoCore");

    // A workspace with a single agent prints no row of its own: the branch rides on the agent row,
    // so the title appears once and the page fits more projects.
    expect(container?.querySelector('[data-testid="console-workspace-row-srv-1:ws-1"]')).toBeNull();

    // Check agent row
    const agentRow = container?.querySelector('[data-testid="console-agent-row-ag-1"]');
    expect(agentRow).not.toBeNull();
    expect(agentRow?.textContent).toContain("Feature Agent");
    expect(agentRow?.textContent).toContain("main");
    expect(agentRow?.textContent).toContain("需要输入");

    // Check Paseo subagent item
    const subagentItem = container?.querySelector('[data-testid="subagent-item-sub-1"]');
    expect(subagentItem).not.toBeNull();
    expect(subagentItem?.textContent).toContain("Researcher");

    // Check provider subagent item
    const provSubItem = container?.querySelector('[data-testid="subagent-item-prov-1"]');
    expect(provSubItem).not.toBeNull();
    expect(provSubItem?.textContent).toContain("Searching");
  });

  it("gives a workspace with several agents its own row and counts the project's agents", () => {
    const rawWs = mockWorkspaceDescriptor("ws-1", "main");
    const wsEntry = createSidebarWorkspaceEntry({ serverId: "srv-1", workspace: rawWs });

    mockModelData.current = {
      totalProjects: 1,
      totalWorkspaces: 1,
      totalAgents: 2,
      focusedTarget: null,
      projects: [
        {
          id: "proj-1",
          displayName: "PaseoCore",
          agentCount: 2,
          bucket: "running",
          workspaces: [
            {
              serverId: "srv-1",
              workspaceKey: "srv-1:ws-1",
              workspaceId: "ws-1",
              workspace: wsEntry,
              bucket: "running",
              isSelected: false,
              agents: [
                {
                  serverId: "srv-1",
                  workspaceId: "ws-1",
                  bucket: "running",
                  isActive: false,
                  agent: mockAgent("ag-1", "First Agent"),
                  subagents: [],
                },
                {
                  serverId: "srv-1",
                  workspaceId: "ws-1",
                  bucket: "done",
                  isActive: false,
                  agent: mockAgent("ag-2", "Second Agent"),
                  subagents: [],
                },
              ],
            },
          ],
        },
      ],
    };

    act(() => {
      root?.render(<ConsoleWorkspacesTab />);
    });

    expect(
      container?.querySelector('[data-testid="console-project-count-proj-1"]')?.textContent,
    ).toBe("2");

    const workspaceRow = container?.querySelector(
      '[data-testid="console-workspace-row-srv-1:ws-1"]',
    );
    expect(workspaceRow).not.toBeNull();
    expect(workspaceRow?.textContent).toBe("main");

    // Two agents under one branch: neither agent row repeats the branch on a second line.
    const firstAgentRow = container?.querySelector('[data-testid="console-agent-row-ag-1"]');
    expect(firstAgentRow?.textContent).toContain("First Agent");
    expect(firstAgentRow?.textContent).not.toContain("main");
  });

  it("clicking workspace calls navigateToWorkspace with serverId and workspaceId", () => {
    // THOR(p2-29): a workspace with no agent has no conversation to open, so the row keeps its old job.
    latestTopLevelAgentId = null;
    const rawWs = mockWorkspaceDescriptor("ws-1", "feature");
    const wsEntry = createSidebarWorkspaceEntry({ serverId: "srv-1", workspace: rawWs });

    mockModelData.current = {
      totalProjects: 1,
      totalWorkspaces: 1,
      totalAgents: 0,
      focusedTarget: null,
      projects: [
        {
          id: "proj-1",
          displayName: "PaseoCore",
          agentCount: 1,
          bucket: "done",
          workspaces: [
            {
              serverId: "srv-1",
              workspaceKey: "srv-1:ws-1",
              workspaceId: "ws-1",
              workspace: wsEntry,
              bucket: "done",
              isSelected: false,
              agents: [],
            },
          ],
        },
      ],
    };

    act(() => {
      root?.render(<ConsoleWorkspacesTab />);
    });

    const workspaceRow = container?.querySelector(
      '[data-testid="console-workspace-row-srv-1:ws-1"]',
    );
    expect(workspaceRow).not.toBeNull();

    act(() => {
      workspaceRow?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(navigateToWorkspaceMock).toHaveBeenCalledTimes(1);
    expect(navigateToWorkspaceMock).toHaveBeenCalledWith({
      serverId: "srv-1",
      workspaceId: "ws-1",
    });
  });

  it("clicking agent opens its lower-screen conversation and leaves the upper screen alone", () => {
    const rawWs = mockWorkspaceDescriptor("ws-1", "main");
    const wsEntry = createSidebarWorkspaceEntry({ serverId: "srv-1", workspace: rawWs });

    mockModelData.current = {
      totalProjects: 1,
      totalWorkspaces: 1,
      totalAgents: 1,
      focusedTarget: null,
      projects: [
        {
          id: "proj-1",
          displayName: "PaseoCore",
          agentCount: 1,
          bucket: "done",
          workspaces: [
            {
              serverId: "srv-1",
              workspaceKey: "srv-1:ws-1",
              workspaceId: "ws-1",
              workspace: wsEntry,
              bucket: "done",
              isSelected: false,
              agents: [
                {
                  serverId: "srv-1",
                  workspaceId: "ws-1",
                  bucket: "done",
                  isActive: false,
                  agent: mockAgent("ag-42", "My Agent"),
                  subagents: [],
                },
              ],
            },
          ],
        },
      ],
    };

    act(() => {
      root?.render(<ConsoleWorkspacesTab />);
    });

    const agentRow = container?.querySelector('[data-testid="console-agent-row-ag-42"]');
    expect(agentRow).not.toBeNull();

    act(() => {
      agentRow?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(openBottomConversationMock).toHaveBeenCalledTimes(1);
    expect(openBottomConversationMock).toHaveBeenCalledWith({
      serverId: "srv-1",
      agentId: "ag-42",
      workspaceId: "ws-1",
    });
    expect(navigateToAgentMock).not.toHaveBeenCalled();
  });

  it("clicking a workspace opens its most recently active top-level agent", () => {
    // THOR(p2-29): the workspace row only switched the upper screen, so on the lower screen the press
    // did nothing at all. It opens the agent a preview tab would bind to — the workspace's most
    // recently active top-level agent — which is not necessarily the first row drawn below it.
    latestTopLevelAgentId = "ag-8";
    const rawWs = mockWorkspaceDescriptor("ws-1", "main");
    const wsEntry = createSidebarWorkspaceEntry({ serverId: "srv-1", workspace: rawWs });

    mockModelData.current = {
      totalProjects: 1,
      totalWorkspaces: 1,
      totalAgents: 2,
      focusedTarget: null,
      projects: [
        {
          id: "proj-1",
          displayName: "PaseoCore",
          agentCount: 2,
          bucket: "done",
          workspaces: [
            {
              serverId: "srv-1",
              workspaceKey: "srv-1:ws-1",
              workspaceId: "ws-1",
              workspace: wsEntry,
              bucket: "done",
              isSelected: false,
              agents: [
                {
                  serverId: "srv-1",
                  workspaceId: "ws-1",
                  bucket: "done",
                  isActive: false,
                  agent: mockAgent("ag-7", "First Agent"),
                  subagents: [],
                },
                {
                  serverId: "srv-1",
                  workspaceId: "ws-1",
                  bucket: "done",
                  isActive: false,
                  agent: mockAgent("ag-8", "Second Agent"),
                  subagents: [],
                },
              ],
            },
          ],
        },
      ],
    };

    act(() => {
      root?.render(<ConsoleWorkspacesTab />);
    });

    const workspaceRow = container?.querySelector(
      '[data-testid="console-workspace-row-srv-1:ws-1"]',
    );
    expect(workspaceRow).not.toBeNull();

    act(() => {
      workspaceRow?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(openBottomConversationMock).toHaveBeenCalledTimes(1);
    expect(openBottomConversationMock).toHaveBeenCalledWith({
      serverId: "srv-1",
      agentId: "ag-8",
      workspaceId: "ws-1",
    });
    expect(navigateToWorkspaceMock).not.toHaveBeenCalled();
  });

  it("clicking agent opens its lower-screen conversation and leaves the upper screen alone", () => {
    const rawWs = mockWorkspaceDescriptor("ws-1", "main");
    const wsEntry = createSidebarWorkspaceEntry({ serverId: "srv-1", workspace: rawWs });

    mockModelData.current = {
      totalProjects: 1,
      totalWorkspaces: 1,
      totalAgents: 1,
      focusedTarget: null,
      projects: [
        {
          id: "proj-1",
          displayName: "PaseoCore",
          agentCount: 1,
          bucket: "done",
          workspaces: [
            {
              serverId: "srv-1",
              workspaceKey: "srv-1:ws-1",
              workspaceId: "ws-1",
              workspace: wsEntry,
              bucket: "done",
              isSelected: false,
              agents: [
                {
                  serverId: "srv-1",
                  workspaceId: "ws-1",
                  bucket: "done",
                  isActive: false,
                  agent: mockAgent("ag-42", "My Agent"),
                  subagents: [],
                },
              ],
            },
          ],
        },
      ],
    };

    act(() => {
      root?.render(<ConsoleWorkspacesTab />);
    });

    const agentRow = container?.querySelector('[data-testid="console-agent-row-ag-42"]');
    expect(agentRow).not.toBeNull();

    act(() => {
      agentRow?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(openBottomConversationMock).toHaveBeenCalledTimes(1);
    expect(openBottomConversationMock).toHaveBeenCalledWith({
      serverId: "srv-1",
      agentId: "ag-42",
      workspaceId: "ws-1",
    });
    expect(navigateToAgentMock).not.toHaveBeenCalled();
  });

  it("clicking a workspace opens its most recently active top-level agent", () => {
    // THOR(p2-29): the workspace row only switched the upper screen, so on the lower screen the press
    // did nothing at all. It opens the agent a preview tab would bind to — the workspace's most
    // recently active top-level agent — which is not necessarily the first row drawn below it.
    latestTopLevelAgentId = "ag-8";
    const rawWs = mockWorkspaceDescriptor("ws-1", "main");
    const wsEntry = createSidebarWorkspaceEntry({ serverId: "srv-1", workspace: rawWs });

    mockModelData.current = {
      totalProjects: 1,
      totalWorkspaces: 1,
      totalAgents: 2,
      focusedTarget: null,
      projects: [
        {
          id: "proj-1",
          displayName: "PaseoCore",
          agentCount: 2,
          bucket: "done",
          workspaces: [
            {
              serverId: "srv-1",
              workspaceKey: "srv-1:ws-1",
              workspaceId: "ws-1",
              workspace: wsEntry,
              bucket: "done",
              isSelected: false,
              agents: [
                {
                  serverId: "srv-1",
                  workspaceId: "ws-1",
                  bucket: "done",
                  isActive: false,
                  agent: mockAgent("ag-7", "First Agent"),
                  subagents: [],
                },
                {
                  serverId: "srv-1",
                  workspaceId: "ws-1",
                  bucket: "done",
                  isActive: false,
                  agent: mockAgent("ag-8", "Second Agent"),
                  subagents: [],
                },
              ],
            },
          ],
        },
      ],
    };

    act(() => {
      root?.render(<ConsoleWorkspacesTab />);
    });

    const workspaceRow = container?.querySelector(
      '[data-testid="console-workspace-row-srv-1:ws-1"]',
    );
    expect(workspaceRow).not.toBeNull();

    act(() => {
      workspaceRow?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(openBottomConversationMock).toHaveBeenCalledTimes(1);
    expect(openBottomConversationMock).toHaveBeenCalledWith({
      serverId: "srv-1",
      agentId: "ag-8",
      workspaceId: "ws-1",
    });
    expect(navigateToWorkspaceMock).not.toHaveBeenCalled();
  });

  it("clicking a workspace with no agent only switches the upper screen", () => {
    // THOR(p2-29): with nothing to open, the row keeps its old job — it is a label for the rows below.
    latestTopLevelAgentId = null;
    const rawWs = mockWorkspaceDescriptor("ws-1", "main");
    const wsEntry = createSidebarWorkspaceEntry({ serverId: "srv-1", workspace: rawWs });

    mockModelData.current = {
      totalProjects: 1,
      totalWorkspaces: 1,
      totalAgents: 0,
      focusedTarget: null,
      projects: [
        {
          id: "proj-1",
          displayName: "PaseoCore",
          agentCount: 0,
          bucket: "done",
          workspaces: [
            {
              serverId: "srv-1",
              workspaceKey: "srv-1:ws-1",
              workspaceId: "ws-1",
              workspace: wsEntry,
              bucket: "done",
              isSelected: false,
              agents: [],
            },
          ],
        },
      ],
    };

    act(() => {
      root?.render(<ConsoleWorkspacesTab />);
    });

    const workspaceRow = container?.querySelector(
      '[data-testid="console-workspace-row-srv-1:ws-1"]',
    );
    act(() => {
      workspaceRow?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(openBottomConversationMock).not.toHaveBeenCalled();
    expect(navigateToWorkspaceMock).toHaveBeenCalledWith({
      serverId: "srv-1",
      workspaceId: "ws-1",
    });
  });

  it("clicking Paseo subagent calls navigateToAgent", () => {
    const rawWs = mockWorkspaceDescriptor("ws-1", "main");
    const wsEntry = createSidebarWorkspaceEntry({ serverId: "srv-1", workspace: rawWs });

    const paseoSubagent: SubagentRow = {
      kind: "paseo",
      id: "sub-10",
      address: { serverId: "srv-1", agentId: "sub-10" },
      provider: "claude",
      title: "Child Agent",
      description: null,
      subtitle: null,
      status: "running",
      turn: TURN_LIVENESS_IDLE,
      requiresAttention: false,
      createdAt: new Date(),
    };

    mockModelData.current = {
      totalProjects: 1,
      totalWorkspaces: 1,
      totalAgents: 1,
      focusedTarget: null,
      projects: [
        {
          id: "proj-1",
          displayName: "PaseoCore",
          agentCount: 1,
          bucket: "done",
          workspaces: [
            {
              serverId: "srv-1",
              workspaceKey: "srv-1:ws-1",
              workspaceId: "ws-1",
              workspace: wsEntry,
              bucket: "done",
              isSelected: false,
              agents: [
                {
                  serverId: "srv-1",
                  workspaceId: "ws-1",
                  bucket: "done",
                  isActive: false,
                  agent: mockAgent("ag-1", "Parent"),
                  subagents: [paseoSubagent],
                },
              ],
            },
          ],
        },
      ],
    };

    act(() => {
      root?.render(<ConsoleWorkspacesTab />);
    });

    const subagentRow = container?.querySelector('[data-testid="subagent-item-sub-10"]');
    expect(subagentRow).not.toBeNull();

    act(() => {
      subagentRow?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(navigateToAgentMock).toHaveBeenCalledTimes(1);
    expect(navigateToAgentMock).toHaveBeenCalledWith({
      serverId: "srv-1",
      agentId: "sub-10",
      workspaceId: "ws-1",
    });
  });

  it("clicking provider subagent opens viewer via openPreferredWorkspaceTarget and cannot navigate as regular agent", () => {
    const rawWs = mockWorkspaceDescriptor("ws-1", "main");
    const wsEntry = createSidebarWorkspaceEntry({ serverId: "srv-1", workspace: rawWs });

    const providerSubagent: SubagentRow = {
      kind: "provider",
      id: "prov-99",
      parentAgentId: "ag-1",
      provider: "claude",
      title: "Provider Subagent",
      description: null,
      subtitle: "Provider subagent task",
      status: "running",
      requiresAttention: false,
      createdAt: new Date(),
    };

    mockModelData.current = {
      totalProjects: 1,
      totalWorkspaces: 1,
      totalAgents: 1,
      focusedTarget: null,
      projects: [
        {
          id: "proj-1",
          displayName: "PaseoCore",
          agentCount: 1,
          bucket: "done",
          workspaces: [
            {
              serverId: "srv-1",
              workspaceKey: "srv-1:ws-1",
              workspaceId: "ws-1",
              workspace: wsEntry,
              bucket: "done",
              isSelected: false,
              agents: [
                {
                  serverId: "srv-1",
                  workspaceId: "ws-1",
                  bucket: "done",
                  isActive: false,
                  agent: mockAgent("ag-1", "Parent"),
                  subagents: [providerSubagent],
                },
              ],
            },
          ],
        },
      ],
    };

    act(() => {
      root?.render(<ConsoleWorkspacesTab />);
    });

    const provRow = container?.querySelector('[data-testid="subagent-item-prov-99"]');
    expect(provRow).not.toBeNull();

    act(() => {
      provRow?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    // Cannot navigate to provider subagent as a message-sending agent
    expect(navigateToAgentMock).not.toHaveBeenCalled();

    // Opens on upper screen via openPreferredWorkspaceTarget
    expect(openPreferredWorkspaceTargetMock).toHaveBeenCalledWith({
      workspaceKey: "srv-1:ws-1",
      target: {
        kind: "provider_subagent",
        parentAgentId: "ag-1",
        subagentId: "prov-99",
      },
      source: "subagents",
      preferences: { explorerChanges: false },
    });
  });

  it("highlights the focused agent and the focused subagent from the injected selection", () => {
    const rawWs = mockWorkspaceDescriptor("ws-1", "main");
    const wsEntry = createSidebarWorkspaceEntry({ serverId: "srv-1", workspace: rawWs });

    const paseoSubagent: SubagentRow = {
      kind: "paseo",
      id: "sub-focused",
      address: { serverId: "srv-1", agentId: "sub-focused" },
      provider: "claude",
      title: "Focused Child",
      description: null,
      subtitle: null,
      status: "running",
      turn: TURN_LIVENESS_IDLE,
      requiresAttention: false,
      createdAt: new Date(),
    };

    mockModelData.current = {
      totalProjects: 1,
      totalWorkspaces: 1,
      totalAgents: 1,
      focusedTarget: {
        kind: "agent",
        serverId: "srv-1",
        workspaceId: "ws-1",
        agentId: "sub-focused",
      },
      projects: [
        {
          id: "proj-1",
          displayName: "PaseoCore",
          agentCount: 1,
          bucket: "running",
          workspaces: [
            {
              serverId: "srv-1",
              workspaceKey: "srv-1:ws-1",
              workspaceId: "ws-1",
              workspace: wsEntry,
              bucket: "running",
              isSelected: true,
              agents: [
                {
                  serverId: "srv-1",
                  workspaceId: "ws-1",
                  bucket: "running",
                  isActive: false,
                  agent: mockAgent("ag-1", "Parent"),
                  subagents: [paseoSubagent],
                },
              ],
            },
          ],
        },
      ],
    };

    act(() => {
      root?.render(<ConsoleWorkspacesTab />);
    });

    const agentRow = container?.querySelector('[data-testid="console-agent-row-ag-1"]');
    const subagentRow = container?.querySelector('[data-testid="subagent-item-sub-focused"]');
    expect(agentRow?.getAttribute("aria-selected")).toBe("false");
    expect(subagentRow?.getAttribute("aria-selected")).toBe("true");
  });

  it("highlights only the provider subagent whose parent matches when two parents share a subagent id", () => {
    const rawWs = mockWorkspaceDescriptor("ws-1", "main");
    const wsEntry = createSidebarWorkspaceEntry({ serverId: "srv-1", workspace: rawWs });

    const sharedProviderSubagent = {
      kind: "provider" as const,
      id: "prov-dup",
      provider: "claude" as const,
      title: "Search",
      description: null,
      subtitle: null,
      status: "running" as const,
      requiresAttention: false,
      createdAt: new Date(),
    };

    mockModelData.current = {
      totalProjects: 1,
      totalWorkspaces: 1,
      totalAgents: 2,
      focusedTarget: {
        kind: "provider_subagent",
        serverId: "srv-1",
        workspaceId: "ws-1",
        parentAgentId: "ag-2",
        subagentId: "prov-dup",
      },
      projects: [
        {
          id: "proj-1",
          displayName: "PaseoCore",
          agentCount: 1,
          bucket: "running",
          workspaces: [
            {
              serverId: "srv-1",
              workspaceKey: "srv-1:ws-1",
              workspaceId: "ws-1",
              workspace: wsEntry,
              bucket: "running",
              isSelected: true,
              agents: [
                {
                  serverId: "srv-1",
                  workspaceId: "ws-1",
                  bucket: "running",
                  isActive: false,
                  agent: mockAgent("ag-1", "Parent One"),
                  subagents: [{ ...sharedProviderSubagent, parentAgentId: "ag-1" }],
                },
                {
                  serverId: "srv-1",
                  workspaceId: "ws-1",
                  bucket: "running",
                  isActive: false,
                  agent: mockAgent("ag-2", "Parent Two"),
                  subagents: [{ ...sharedProviderSubagent, parentAgentId: "ag-2" }],
                },
              ],
            },
          ],
        },
      ],
    };

    act(() => {
      root?.render(<ConsoleWorkspacesTab />);
    });

    const parentOneRow = container?.querySelector(
      '[data-testid="console-agent-block-ag-1"] [data-testid="subagent-item-prov-dup"]',
    );
    const parentTwoRow = container?.querySelector(
      '[data-testid="console-agent-block-ag-2"] [data-testid="subagent-item-prov-dup"]',
    );

    expect(parentOneRow?.getAttribute("aria-selected")).toBe("false");
    expect(parentTwoRow?.getAttribute("aria-selected")).toBe("true");
  });
});
