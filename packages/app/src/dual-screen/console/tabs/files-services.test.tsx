/**
 * @vitest-environment jsdom
 */
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WorkspaceScriptPayload } from "@getpaseo/protocol/messages";

const LABELS: Record<string, string> = {
  "workspace.scripts.accessibility.openService": "View {{scriptName}} service",
};

const scripts: WorkspaceScriptPayload[] = [];

const spies = vi.hoisted(() => ({
  openUpperBrowserUrl: vi.fn(),
}));

vi.mock("../open-browser-target", () => ({
  openUpperBrowserUrl: (url: string) => spies.openUpperBrowserUrl(url),
}));

vi.mock("@/stores/session-store-hooks", () => ({
  useWorkspaceFields: () => scripts,
}));

const connection = vi.hoisted(() => ({ activeConnection: null as unknown }));

vi.mock("@/runtime/host-runtime", () => ({
  useHostRuntimeSnapshot: () => ({ activeConnection: connection.activeConnection }),
}));

vi.mock("react-i18next", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    useTranslation: () => ({
      t: (key: string, params?: Record<string, string>) => {
        const template = LABELS[key] ?? key;
        return params
          ? template.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => params[name] ?? "")
          : template;
      },
    }),
  };
});

import { visibleWorkspaceStore } from "../../shared/visible-workspace";
import { FilesServices } from "./files-services";

function service(overrides: Partial<WorkspaceScriptPayload>): WorkspaceScriptPayload {
  return {
    scriptName: "web",
    type: "service",
    hostname: "localhost",
    port: 5173,
    proxyUrl: null,
    lifecycle: "running",
    health: "healthy",
    exitCode: null,
    terminalId: null,
    ...overrides,
  } as WorkspaceScriptPayload;
}

let unpublish: (() => void) | null = null;

beforeEach(() => {
  spies.openUpperBrowserUrl.mockClear();
  scripts.length = 0;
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

describe("FilesServices", () => {
  beforeEach(() => {
    connection.activeConnection = { type: "directTcp", endpoint: "daemon-host:6767" };
  });

  it("lists a service on the daemon's own host, which the device can reach", () => {
    scripts.push(service({ port: 5173 }));
    render(<FilesServices />);

    const row = screen.getByTestId("console-more-files-service-web");
    expect(row.textContent).toBe("webdaemon-host:5173");
    fireEvent.click(row);
    expect(spies.openUpperBrowserUrl).toHaveBeenCalledWith("http://daemon-host:5173");
  });

  it("leaves out a service whose only address is the daemon's localhost proxy", () => {
    connection.activeConnection = { type: "relay", serverId: "srv" };
    scripts.push(
      service({ localProxyUrl: "http://web--main--repo.localhost:6767" }),
      service({ scriptName: "api", localProxyUrl: "http://api.localhost:6767" }),
    );
    render(<FilesServices />);

    expect(screen.queryByTestId("console-more-files-services")).toBeNull();
  });

  it("prefers the public alias when the daemon publishes one", () => {
    connection.activeConnection = { type: "relay", serverId: "srv" };
    scripts.push(
      service({
        publicProxyUrl: "https://web.tailnet.ts.net",
        localProxyUrl: "http://web--main--repo.localhost:6767",
      }),
    );
    render(<FilesServices />);

    const row = screen.getByTestId("console-more-files-service-web");
    expect(row.textContent).toBe("webweb.tailnet.ts.net");
    fireEvent.click(row);
    expect(spies.openUpperBrowserUrl).toHaveBeenCalledWith("https://web.tailnet.ts.net");
  });

  it("keeps the reachable rows while dropping the local-only ones", () => {
    // No port means no direct address, so only the daemon-side proxy name is left.
    scripts.push(
      service({ scriptName: "dev", port: null, localProxyUrl: "http://dev.localhost:6767" }),
      service({ scriptName: "docs", port: 4000 }),
    );
    render(<FilesServices />);

    expect(screen.queryByTestId("console-more-files-service-dev")).toBeNull();
    expect(screen.getByTestId("console-more-files-service-docs").textContent).toBe(
      "docsdaemon-host:4000",
    );
  });

  it("renders nothing when no script answers on an address", () => {
    scripts.push(service({ lifecycle: "stopped" }), service({ type: "script" }));
    render(<FilesServices />);

    expect(screen.queryByTestId("console-more-files-services")).toBeNull();
  });
});
