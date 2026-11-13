import type { TFunction } from "i18next";
import { describe, expect, it } from "vitest";
import type { ConsoleReminder } from "../console/reminders-model";
import {
  buildThorNotificationContent,
  planThorNotificationOpen,
  planThorNotifications,
  reminderSignature,
  shouldPostThorNotification,
  thorNotificationIdentifier,
  type ThorNotificationPlanInput,
} from "./model";

const mockT = ((key: string) => {
  const table: Record<string, string> = {
    "console.reminder.needsAnswer": "等你回答",
    "console.reminder.needsApproval": "等你审批",
    "console.reminder.failed": "失败",
    "console.reminder.readyToReview": "待查看",
  };
  return table[key] ?? key;
}) as unknown as TFunction;

function reminder(overrides: Partial<ConsoleReminder> = {}): ConsoleReminder {
  return {
    id: "srv-1:ag-1",
    serverId: "srv-1",
    agentId: "ag-1",
    workspaceId: "ws-1",
    bucket: "attention",
    projectName: "Thor-paseo",
    agentName: "Fixer",
    needsInputKind: null,
    timestamp: new Date("2026-11-10T10:00:00Z"),
    ...overrides,
  };
}

function plan(input: Partial<ThorNotificationPlanInput> & { reminders: ConsoleReminder[] }) {
  return planThorNotifications({
    previous: new Map(),
    hydratedServers: ["srv-1"],
    primedServers: new Set(),
    t: mockT,
    ...input,
  });
}

describe("planThorNotifications", () => {
  it("treats a server's first hydrated pass as a baseline instead of a burst", () => {
    const result = plan({
      reminders: [
        reminder({ agentId: "ag-1" }),
        reminder({ agentId: "ag-2", id: "srv-1:ag-2" }),
        reminder({ agentId: "ag-3", id: "srv-1:ag-3", bucket: "failed" }),
      ],
    });
    expect(result.contents).toEqual([]);
    expect(result.primedServers.has("srv-1")).toBe(true);
    expect([...result.signatures.keys()]).toEqual(["srv-1:ag-1", "srv-1:ag-2", "srv-1:ag-3"]);
  });

  it("emits nothing for a server whose agents have not hydrated yet", () => {
    const result = plan({
      reminders: [reminder()],
      hydratedServers: [],
      t: mockT,
    });
    expect(result.contents).toEqual([]);
    expect(result.primedServers.has("srv-1")).toBe(false);
    expect(result.signatures.size).toBe(1);
  });

  it("notifies when an agent moves into finished, error or a pending request", () => {
    const primed = plan({ reminders: [reminder({ bucket: "attention" })] });
    const base = {
      previous: primed.signatures,
      primedServers: primed.primedServers,
      hydratedServers: ["srv-1"],
      t: mockT,
    };

    const finished = planThorNotifications({
      ...base,
      reminders: [reminder({ bucket: "attention" })],
    });
    expect(finished.contents).toEqual([]);

    const approval = planThorNotifications({
      ...base,
      reminders: [reminder({ bucket: "needs_input", needsInputKind: "approval" })],
    });
    expect(approval.contents.map((content) => content.data.reason)).toEqual(["permission"]);

    const failed = planThorNotifications({
      ...base,
      reminders: [reminder({ bucket: "failed" })],
    });
    expect(failed.contents.map((content) => content.data.reason)).toEqual(["error"]);
  });

  it("notifies again when a pending question turns into a pending approval", () => {
    const question = plan({
      reminders: [reminder({ bucket: "needs_input", needsInputKind: "question" })],
    });
    const approval = planThorNotifications({
      previous: question.signatures,
      primedServers: question.primedServers,
      reminders: [reminder({ bucket: "needs_input", needsInputKind: "approval" })],
      hydratedServers: ["srv-1"],
      t: mockT,
    });
    expect(approval.contents.map((content) => content.body)).toEqual(["等你审批"]);
  });

  it("notifies for an agent that appears in an already primed session", () => {
    const primed = plan({ reminders: [] });
    const result = planThorNotifications({
      previous: primed.signatures,
      primedServers: primed.primedServers,
      reminders: [reminder({ agentId: "ag-new", id: "srv-1:ag-new", bucket: "failed" })],
      hydratedServers: ["srv-1"],
      t: mockT,
    });
    expect(result.contents).toHaveLength(1);
    expect(result.contents[0]?.data.agentId).toBe("ag-new");
  });

  it("keeps one identifier per agent so a newer event replaces the old notification", () => {
    const finished = buildThorNotificationContent(reminder({ bucket: "attention" }), mockT);
    const failed = buildThorNotificationContent(reminder({ bucket: "failed" }), mockT);
    expect(finished.identifier).toBe(failed.identifier);
    expect(finished.identifier).toBe(thorNotificationIdentifier("srv-1", "ag-1"));
    expect(finished.identifier).not.toBe(
      buildThorNotificationContent(reminder({ agentId: "ag-2" }), mockT).identifier,
    );
  });

  it("forgets agents that are no longer reminders, so their next event is new again", () => {
    const primed = plan({ reminders: [reminder()] });
    const cleared = planThorNotifications({
      previous: primed.signatures,
      primedServers: primed.primedServers,
      reminders: [],
      hydratedServers: ["srv-1"],
      t: mockT,
    });
    expect(cleared.contents).toEqual([]);
    expect(cleared.signatures.size).toBe(0);
    expect(reminderSignature(reminder({ bucket: "needs_input", needsInputKind: "question" }))).toBe(
      "needs_input:question",
    );
  });
});

describe("buildThorNotificationContent", () => {
  it("puts the project and the agent in the title and the app's own status words in the body", () => {
    expect(buildThorNotificationContent(reminder({ bucket: "attention" }), mockT)).toMatchObject({
      title: "Thor-paseo · Fixer",
      body: "待查看",
      data: { serverId: "srv-1", workspaceId: "ws-1", agentId: "ag-1", reason: "finished" },
    });
    expect(
      buildThorNotificationContent(
        reminder({ bucket: "needs_input", needsInputKind: "question" }),
        mockT,
      ).body,
    ).toBe("等你回答");
    expect(buildThorNotificationContent(reminder({ bucket: "failed" }), mockT).body).toBe("失败");
  });

  it("drops the separator when the workspace has no project name", () => {
    expect(buildThorNotificationContent(reminder({ projectName: "" }), mockT).title).toBe("Fixer");
  });
});

describe("shouldPostThorNotification", () => {
  const input = { appActive: true, upperAgentId: null, bottomAgentId: null, agentId: "ag-1" };

  it("posts while the app is in the background, whatever the screens were showing", () => {
    expect(shouldPostThorNotification({ ...input, appActive: false, upperAgentId: "ag-1" })).toBe(
      true,
    );
    expect(shouldPostThorNotification({ ...input, appActive: false, bottomAgentId: "ag-1" })).toBe(
      true,
    );
  });

  it("stays quiet while the user is looking at that agent on either screen", () => {
    expect(shouldPostThorNotification({ ...input, upperAgentId: "ag-1" })).toBe(false);
    expect(shouldPostThorNotification({ ...input, bottomAgentId: "ag-1" })).toBe(false);
  });

  it("still posts for another agent while the app is in the foreground", () => {
    expect(
      shouldPostThorNotification({ ...input, upperAgentId: "ag-2", bottomAgentId: "ag-3" }),
    ).toBe(true);
  });
});

describe("planThorNotificationOpen", () => {
  it("opens the agent's conversation page on the lower screen", () => {
    expect(
      planThorNotificationOpen({ serverId: "srv-1", agentId: "ag-1", workspaceId: "ws-1" }),
    ).toEqual({ serverId: "srv-1", workspaceId: "ws-1", agentId: "ag-1" });
  });

  it("opens nothing when the agent cannot be placed in a workspace", () => {
    expect(
      planThorNotificationOpen({ serverId: "srv-1", agentId: "ag-1", workspaceId: null }),
    ).toBe(null);
  });
});
