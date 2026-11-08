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

vi.mock("react-i18next", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-i18next")>();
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

import type { ConsoleProjectItem } from "./workspaces-model";
import type { Agent, WorkspaceDescriptor } from "@/stores/session-store";
import { DRAFT_CAPABILITIES } from "@/composer/draft/timeline";
import { TURN_LIVENESS_IDLE } from "@/timeline/turn-liveness";
import type { AgentProvider } from "@getpaseo/protocol/agent-types";

function mockWorkspace(id: string, name: string): WorkspaceDescriptor {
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
  },
}));

vi.mock("./workspaces-model", () => ({
  useConsoleWorkspacesModel: () => mockModelData.current,
}));

vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

import { ConsoleWorkspacesTab } from "./console-workspaces-tab";

describe("ConsoleWorkspacesTab", () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  beforeEach(() => {
    navigateToAgentMock.mockClear();
    navigateToWorkspaceMock.mockClear();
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
    };

    act(() => {
      root?.render(<ConsoleWorkspacesTab />);
    });

    const empty = container?.querySelector('[data-testid="console-tab-content-workspaces"]');
    expect(empty).not.toBeNull();
  });

  it("renders projects, workspaces, agents, and subagents with status badges", () => {
    mockModelData.current = {
      totalProjects: 1,
      totalWorkspaces: 1,
      totalAgents: 1,
      projects: [
        {
          id: "proj-1",
          displayName: "PaseoCore",
          bucket: "needs_input",
          workspaces: [
            {
              serverId: "srv-1",
              workspaceKey: "srv-1:ws-1",
              bucket: "needs_input",
              isSelected: true,
              workspace: mockWorkspace("ws-1", "main"),
              agents: [
                {
                  serverId: "srv-1",
                  workspaceId: "ws-1",
                  bucket: "needs_input",
                  isActive: true,
                  totalSubagentCount: 2,
                  agent: mockAgent("ag-1", "Feature Agent"),
                  subagents: [
                    {
                      id: "sub-1",
                      serverId: "srv-1",
                      parentAgentId: "ag-1",
                      title: "Researcher",
                      description: null,
                      status: "running",
                      bucket: "running",
                      isProviderSubagent: false,
                      provider: "claude",
                      createdAt: new Date(),
                    },
                  ],
                  providerSubagents: [
                    {
                      id: "prov-1",
                      serverId: "srv-1",
                      parentAgentId: "ag-1",
                      title: "File Search",
                      description: "Searching",
                      status: "running",
                      bucket: "running",
                      isProviderSubagent: true,
                      provider: "claude",
                      createdAt: new Date(),
                    },
                  ],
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

    // Check workspace row
    const workspaceRow = container?.querySelector(
      '[data-testid="console-workspace-row-srv-1:ws-1"]',
    );
    expect(workspaceRow).not.toBeNull();
    expect(workspaceRow?.textContent).toContain("main");
    expect(workspaceRow?.textContent).toContain("需要输入");

    // Check agent row
    const agentRow = container?.querySelector('[data-testid="console-agent-row-ag-1"]');
    expect(agentRow).not.toBeNull();
    expect(agentRow?.textContent).toContain("Feature Agent");
    expect(agentRow?.textContent).toContain("需要输入");

    // Check Paseo subagent row
    const subagentRow = container?.querySelector('[data-testid="console-subagent-row-sub-1"]');
    expect(subagentRow).not.toBeNull();
    expect(subagentRow?.textContent).toContain("Researcher");

    // Check provider subagent row
    const provSubRow = container?.querySelector(
      '[data-testid="console-provider-subagent-row-prov-1"]',
    );
    expect(provSubRow).not.toBeNull();
    expect(provSubRow?.textContent).toContain("File Search");
    expect(provSubRow?.textContent).toContain("Subagent");
  });

  it("clicking workspace calls navigateToWorkspace with serverId and workspaceId", () => {
    mockModelData.current = {
      totalProjects: 1,
      totalWorkspaces: 1,
      totalAgents: 0,
      projects: [
        {
          id: "proj-1",
          displayName: "PaseoCore",
          bucket: "done",
          workspaces: [
            {
              serverId: "srv-1",
              workspaceKey: "srv-1:ws-1",
              bucket: "done",
              isSelected: false,
              workspace: mockWorkspace("ws-1", "feature"),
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

  it("clicking agent calls navigateToAgent with serverId, agentId, and workspaceId", () => {
    mockModelData.current = {
      totalProjects: 1,
      totalWorkspaces: 1,
      totalAgents: 1,
      projects: [
        {
          id: "proj-1",
          displayName: "PaseoCore",
          bucket: "done",
          workspaces: [
            {
              serverId: "srv-1",
              workspaceKey: "srv-1:ws-1",
              bucket: "done",
              isSelected: false,
              workspace: mockWorkspace("ws-1", "main"),
              agents: [
                {
                  serverId: "srv-1",
                  workspaceId: "ws-1",
                  bucket: "done",
                  isActive: false,
                  totalSubagentCount: 0,
                  agent: mockAgent("ag-42", "My Agent"),
                  subagents: [],
                  providerSubagents: [],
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

    expect(navigateToAgentMock).toHaveBeenCalledTimes(1);
    expect(navigateToAgentMock).toHaveBeenCalledWith({
      serverId: "srv-1",
      agentId: "ag-42",
      workspaceId: "ws-1",
    });
  });

  it("clicking Paseo subagent calls navigateToAgent", () => {
    mockModelData.current = {
      totalProjects: 1,
      totalWorkspaces: 1,
      totalAgents: 1,
      projects: [
        {
          id: "proj-1",
          displayName: "PaseoCore",
          bucket: "done",
          workspaces: [
            {
              serverId: "srv-1",
              workspaceKey: "srv-1:ws-1",
              bucket: "done",
              isSelected: false,
              workspace: mockWorkspace("ws-1", "main"),
              agents: [
                {
                  serverId: "srv-1",
                  workspaceId: "ws-1",
                  bucket: "done",
                  isActive: false,
                  totalSubagentCount: 1,
                  agent: mockAgent("ag-1", "Parent"),
                  subagents: [
                    {
                      id: "sub-10",
                      serverId: "srv-1",
                      parentAgentId: "ag-1",
                      title: "Child Agent",
                      description: null,
                      status: "running",
                      bucket: "running",
                      isProviderSubagent: false,
                      provider: "claude",
                      createdAt: new Date(),
                    },
                  ],
                  providerSubagents: [],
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

    const subagentRow = container?.querySelector('[data-testid="console-subagent-row-sub-10"]');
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

  it("provider subagent cannot navigate and does not send messages", () => {
    mockModelData.current = {
      totalProjects: 1,
      totalWorkspaces: 1,
      totalAgents: 1,
      projects: [
        {
          id: "proj-1",
          displayName: "PaseoCore",
          bucket: "done",
          workspaces: [
            {
              serverId: "srv-1",
              workspaceKey: "srv-1:ws-1",
              bucket: "done",
              isSelected: false,
              workspace: mockWorkspace("ws-1", "main"),
              agents: [
                {
                  serverId: "srv-1",
                  workspaceId: "ws-1",
                  bucket: "done",
                  isActive: false,
                  totalSubagentCount: 1,
                  agent: mockAgent("ag-1", "Parent"),
                  subagents: [],
                  providerSubagents: [
                    {
                      id: "prov-99",
                      serverId: "srv-1",
                      parentAgentId: "ag-1",
                      title: "Provider Subagent",
                      description: null,
                      status: "running",
                      bucket: "running",
                      isProviderSubagent: true,
                      provider: "claude",
                      createdAt: new Date(),
                    },
                  ],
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

    const provRow = container?.querySelector(
      '[data-testid="console-provider-subagent-row-prov-99"]',
    );
    expect(provRow).not.toBeNull();

    act(() => {
      provRow?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    // Cannot navigate to provider subagent as a message-sending agent
    expect(navigateToAgentMock).not.toHaveBeenCalled();
  });
});
