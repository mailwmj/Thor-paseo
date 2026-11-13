/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DaemonClient } from "@getpaseo/client/internal/daemon-client";
import { __setThorDualActiveForTest } from "@/dual-top-clean";
import { useApprovalTakeoverSelection } from "@/agent-stream/approval-takeover-selection";
import { useSessionStore } from "@/stores/session-store";
import type { PendingPermission } from "@/types/shared";
import {
  usePermissionRequestController,
  clearPermissionResponse,
  type PermissionRequestController,
} from "@/agent-stream/permission-request-controller";

vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

const { clearQuestionFormDraftMock } = vi.hoisted(() => ({
  clearQuestionFormDraftMock: vi.fn(),
}));

vi.mock("@/components/question-form-card-draft-cache", () => ({
  clearQuestionFormDraft: clearQuestionFormDraftMock,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) =>
      ({
        "common.errors.daemonClientUnavailable": "Daemon client unavailable",
        "message.question.responseFailed": "Could not send your response. Try again.",
      })[key] ?? key,
  }),
}));

const PERMISSION: PendingPermission = {
  key: "perm-1",
  agentId: "agent-1",
  request: {
    id: "req-1",
    provider: "claude",
    kind: "tool",
    name: "bash",
    title: "Run command",
    actions: [
      { id: "deny", label: "Deny", behavior: "deny" },
      { id: "allow", label: "Allow", behavior: "allow" },
    ],
  },
};

async function flushAsyncWork(): Promise<void> {
  for (let index = 0; index < 6; index += 1) {
    await Promise.resolve();
  }
  await new Promise((resolve) => setTimeout(resolve, 0));
  for (let index = 0; index < 6; index += 1) {
    await Promise.resolve();
  }
}

function createClient(response: () => Promise<unknown>): DaemonClient {
  return {
    respondToPermissionAndWait: vi.fn(response),
  } as unknown as DaemonClient;
}

function createHarness(client: DaemonClient | null) {
  let latest: PermissionRequestController | null = null;
  function Probe() {
    latest = usePermissionRequestController({ permission: PERMISSION, client });
    return null;
  }
  return {
    Probe,
    get controller() {
      if (!latest) throw new Error("controller not mounted");
      return latest;
    },
  };
}

describe("usePermissionRequestController", () => {
  let container: HTMLDivElement;
  let root: Root;
  let queryClient: QueryClient;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    clearQuestionFormDraftMock.mockReset();
    useSessionStore.setState({
      sessions: { "": { pendingPermissions: new Map([[PERMISSION.key, PERMISSION]]) } as never },
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    queryClient.clear();
    useSessionStore.setState({ sessions: {} });
    clearPermissionResponse("", PERMISSION.key);
  });

  function mount(Probe: () => null) {
    act(() =>
      root.render(
        <QueryClientProvider client={queryClient}>
          <Probe />
        </QueryClientProvider>,
      ),
    );
  }

  it.each(["success", "failure"] as const)(
    "invalidates old callbacks and unlocks a reappeared request after %s",
    async (outcome) => {
      let rejectResponse!: (error: Error) => void;
      let resolveResponse!: (value: unknown) => void;
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      let calls = 0;
      const client = createClient(() => {
        if (calls++ > 0) return Promise.resolve({ status: "ok" });
        return new Promise((resolve, reject) => {
          resolveResponse = resolve;
          rejectResponse = reject;
        });
      });
      const first = createHarness(client);
      mount(first.Probe);
      const stale = first.controller.respond;
      act(() => useSessionStore.getState().setPendingPermissions("", new Map()));
      await act(async () => {
        stale({ behavior: "allow" });
        await Promise.resolve();
      });
      expect(client.respondToPermissionAndWait).toHaveBeenCalledTimes(0);
      act(() =>
        useSessionStore
          .getState()
          .setPendingPermissions("", new Map([[PERMISSION.key, PERMISSION]])),
      );
      const second = createHarness(client);
      mount(second.Probe);
      await act(async () => {
        second.controller.respond({ behavior: "allow" });
        await Promise.resolve();
      });
      const oldInFlight = second.controller.respond;
      act(() => useSessionStore.getState().setPendingPermissions("", new Map()));
      act(() =>
        useSessionStore
          .getState()
          .setPendingPermissions("", new Map([[PERMISSION.key, PERMISSION]])),
      );
      const third = createHarness(client);
      mount(third.Probe);
      await act(async () => {
        third.controller.respond({ behavior: "allow" });
        await Promise.resolve();
      });
      expect(client.respondToPermissionAndWait).toHaveBeenCalledTimes(1);
      await act(async () => {
        if (outcome === "failure") rejectResponse(new Error("offline"));
        else resolveResponse({ status: "ok" });
        await flushAsyncWork();
      });
      expect(third.controller.isResponding).toBe(false);
      expect(third.controller.errorMessage).toBeNull();
      await act(async () => {
        oldInFlight({ behavior: "allow" });
        await flushAsyncWork();
      });
      expect(client.respondToPermissionAndWait).toHaveBeenCalledTimes(1);
      await act(async () => {
        third.controller.respond({ behavior: "allow" });
        await flushAsyncWork();
      });
      expect(client.respondToPermissionAndWait).toHaveBeenCalledTimes(2);
      errorSpy.mockRestore();
    },
  );

  it("rejects a stale upper-screen callback after ownership moves to the bottom screen", async () => {
    const client = createClient(() => Promise.reject(new Error("offline")));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const harness = createHarness(client);
    mount(harness.Probe);
    await act(async () => {
      harness.controller.respond({ behavior: "allow" });
      await flushAsyncWork();
    });
    const stale = harness.controller.respond;
    __setThorDualActiveForTest(true);
    useApprovalTakeoverSelection.getState().setIdentity(JSON.stringify(["", PERMISSION.key]));
    await act(async () => {
      stale({ behavior: "allow" });
      await Promise.resolve();
    });
    expect(client.respondToPermissionAndWait).toHaveBeenCalledTimes(1);
    __setThorDualActiveForTest(null);
    useApprovalTakeoverSelection.getState().setIdentity(null);
    errorSpy.mockRestore();
  });

  it("submits once when the same request is clicked twice before React Query commits", async () => {
    let resolveResponse: (value: unknown) => void = () => {};
    const pending = new Promise((resolve) => {
      resolveResponse = resolve;
    });
    const client = createClient(() => pending);
    const harness = createHarness(client);
    mount(harness.Probe);

    act(() => {
      harness.controller.respond({ behavior: "allow" });
      harness.controller.respond({ behavior: "allow" });
    });

    await act(async () => {
      await Promise.resolve();
    });
    expect(client.respondToPermissionAndWait).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolveResponse({ status: "ok" });
      await pending;
    });
    expect(clearQuestionFormDraftMock).toHaveBeenCalledWith(JSON.stringify(["", "perm-1"]));
  });

  it("shares an in-flight response and failure across a screen remount", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    let rejectResponse: (error: Error) => void = () => {};
    const client = createClient(
      () =>
        new Promise((_, reject) => {
          rejectResponse = reject;
        }),
    );
    const first = createHarness(client);
    const second = createHarness(client);
    mount(first.Probe);
    await act(async () => {
      first.controller.respond({ behavior: "allow" });
      await Promise.resolve();
    });
    mount(second.Probe);
    await act(async () => {
      second.controller.respond({ behavior: "allow" });
      await Promise.resolve();
    });
    expect(client.respondToPermissionAndWait).toHaveBeenCalledTimes(1);
    await act(async () => {
      rejectResponse(new Error("offline"));
      await flushAsyncWork();
    });
    expect(second.controller.isError).toBe(true);
    await act(async () => {
      second.controller.respond({ behavior: "allow" });
      await Promise.resolve();
    });
    expect(client.respondToPermissionAndWait).toHaveBeenCalledTimes(2);
    await act(async () => {
      rejectResponse(new Error("offline again"));
      await flushAsyncWork();
    });
    errorSpy.mockRestore();
  });

  it("keeps the request retryable after a failed response", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const client = {
      respondToPermissionAndWait: vi
        .fn()
        .mockRejectedValueOnce(new Error("offline"))
        .mockResolvedValueOnce({ status: "ok" }),
    } as unknown as DaemonClient;
    const harness = createHarness(client);
    mount(harness.Probe);

    await act(async () => {
      harness.controller.respond({ behavior: "allow" });
      await flushAsyncWork();
    });
    expect(client.respondToPermissionAndWait).toHaveBeenCalledTimes(1);
    expect(clearQuestionFormDraftMock).not.toHaveBeenCalled();

    await act(async () => {
      harness.controller.respond({ behavior: "allow" });
      await flushAsyncWork();
    });
    expect(client.respondToPermissionAndWait).toHaveBeenCalledTimes(2);
    expect(clearQuestionFormDraftMock).toHaveBeenCalledWith(JSON.stringify(["", "perm-1"]));
    errorSpy.mockRestore();
  });

  it("submits the provider's own action id instead of hardcoding allow or deny", async () => {
    let finish!: (value: unknown) => void;
    const client = createClient(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const harness = createHarness(client);
    mount(harness.Probe);

    act(() => {
      harness.controller.respondToAction({
        id: "allow-once",
        label: "Allow once",
        behavior: "allow",
      });
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(client.respondToPermissionAndWait).toHaveBeenCalledWith(
      "agent-1",
      "req-1",
      { behavior: "allow", selectedActionId: "allow-once" },
      15000,
    );
    expect(harness.controller.respondingActionId).toBe("allow-once");
    await act(async () => {
      finish({ status: "ok" });
      await flushAsyncWork();
    });
  });

  it("reports a localized question error when the response fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const client = createClient(() => Promise.reject(new Error("offline")));
    const harness = createHarness(client);
    mount(harness.Probe);

    await act(async () => {
      harness.controller.respond({ behavior: "deny" });
      await flushAsyncWork();
    });
    expect(harness.controller.isError).toBe(true);
    expect(harness.controller.responseError).toBe("Could not send your response. Try again.");
    errorSpy.mockRestore();
  });

  it("does nothing when the daemon client is unavailable", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const harness = createHarness(null);
    mount(harness.Probe);
    await act(async () => {
      harness.controller.respond({ behavior: "allow" });
      await flushAsyncWork();
    });
    expect(harness.controller.isError).toBe(true);
    expect(harness.controller.errorMessage).toBe("Daemon client unavailable");
    errorSpy.mockRestore();
  });
});
