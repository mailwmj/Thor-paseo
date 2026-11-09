/** @vitest-environment jsdom */
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProjectPlacementPayloadSchema } from "@getpaseo/protocol/messages";
import type { AggregatedAgent } from "@/hooks/use-aggregated-agents";
import type { Agent } from "@/stores/session-store";

vi.mock("@/components/provider-icons", () => ({
  useProviderIcon: () => () => null,
}));
vi.mock("@/hooks/use-time-ago", () => ({
  useTimeAgo: () => "15 分钟前",
}));
vi.mock("@/hooks/use-archive-agent", () => ({
  useArchiveAgent: () => ({ archiveAgent: async () => {} }),
}));
vi.mock("@/stores/session-store", () => ({
  useSessionStore: (selector: (state: { sessions: Record<string, never> }) => unknown) =>
    selector({ sessions: {} }),
}));
vi.mock("@/components/ui/modal", () => ({
  Modal: () => null,
}));
vi.mock("@/utils/navigate-to-agent", () => ({ navigateToAgent: () => {} }));

import { AgentList } from "./agent-list";

const TIMESTAMP = new Date("2026-04-21T10:00:00.000Z");

const AGENT: Agent = {
  serverId: "server-1",
  id: "agent-1",
  provider: "claude",
  status: "idle",
  turn: { phase: "idle", cancellationRequestId: null },
  createdAt: TIMESTAMP,
  updatedAt: TIMESTAMP,
  lastUserMessageAt: null,
  lastActivityAt: TIMESTAMP,
  capabilities: {
    supportsStreaming: true,
    supportsSessionPersistence: true,
    supportsDynamicModes: true,
    supportsMcpServers: true,
    supportsReasoningStream: true,
    supportsToolInvocations: true,
  },
  currentModeId: null,
  availableModes: [],
  pendingPermissions: [],
  persistence: null,
  runtimeInfo: undefined,
  lastUsage: undefined,
  lastError: null,
  title: "Tidy the empty state",
  cwd: "/repo/ledger-core",
  workspaceId: "ws-1",
  model: null,
  features: undefined,
  thinkingOptionId: undefined,
  requiresAttention: false,
  attentionReason: null,
  attentionTimestamp: null,
  archivedAt: null,
  parentAgentId: null,
  labels: {},
  projectPlacement: ProjectPlacementPayloadSchema.parse({
    projectKey: "ledger-core",
    projectName: "ledger-core",
    workspaceName: "ledger-core",
    checkout: {
      cwd: "/repo/ledger-core",
      isGit: true,
      currentBranch: "main",
      remoteUrl: null,
      isPaseoOwnedWorktree: false,
    },
  }),
};

function historyAgent(overrides: Partial<AggregatedAgent> = {}): AggregatedAgent {
  return { ...AGENT, serverLabel: "home", ...overrides };
}

const ROW_TITLE_TEST_ID = "agent-row-title-server-1-agent-1";
const ROW_WORKSPACE_TEST_ID = "agent-row-workspace-server-1-agent-1";
const META_LINE = "ledger-core·main·15 分钟前";

/** The text the list row prints, in render order. */
function rowText(): string {
  return screen.getByTestId("agent-row-server-1-agent-1").textContent ?? "";
}

afterEach(cleanup);

describe("AgentList layout", () => {
  it("keeps the desktop columns and their workspace title by default", () => {
    render(<AgentList agents={[historyAgent()]} />);

    expect(screen.getByTestId(ROW_WORKSPACE_TEST_ID)).toBeTruthy();
    expect(screen.getByTestId(ROW_TITLE_TEST_ID)).toBeTruthy();
  });

  it("stacks the session title over project, branch and relative time", () => {
    render(<AgentList agents={[historyAgent()]} layout="stacked" />);

    // No room on the lower screen for the workspace title plus the desktop meta columns.
    expect(screen.queryByTestId(ROW_WORKSPACE_TEST_ID)).toBeNull();
    expect(rowText()).toBe(`Tidy the empty state${META_LINE}`);
  });

  it("puts the host first on the second line only when several hosts are listed", () => {
    const { rerender } = render(
      <AgentList agents={[historyAgent()]} layout="stacked" showHostColumn={false} />,
    );
    expect(rowText()).toBe(`Tidy the empty state${META_LINE}`);

    rerender(<AgentList agents={[historyAgent()]} layout="stacked" showHostColumn />);
    expect(rowText()).toBe(`Tidy the empty statehome·${META_LINE}`);
  });
});
