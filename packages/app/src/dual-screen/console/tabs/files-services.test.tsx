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
  openBrowserTarget: vi.fn(),
}));

vi.mock("../open-browser-target", () => ({
  openBrowserTarget: (url: string) => spies.openBrowserTarget(url),
}));

vi.mock("@/stores/session-store-hooks", () => ({
  useWorkspaceFields: () => scripts,
}));

vi.mock("@/runtime/host-runtime", () => ({
  useHostRuntimeSnapshot: () => ({ activeConnection: null }),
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
  spies.openBrowserTarget.mockClear();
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
  it("lists a running service with the address upstream resolves for it", () => {
    scripts.push(service({}));
    render(<FilesServices />);

    const row = screen.getByTestId("console-more-files-service-web");
    expect(row.textContent).toBe("weblocalhost:5173");
  });

  it("hands the address to the browser target placeholder", () => {
    scripts.push(service({ port: 8080 }));
    render(<FilesServices />);

    fireEvent.click(screen.getByTestId("console-more-files-service-web"));
    expect(spies.openBrowserTarget).toHaveBeenCalledWith("http://localhost:8080");
  });

  it("prefers the public proxy address when the daemon publishes one", () => {
    scripts.push(service({ publicProxyUrl: "https://web.tailnet.ts.net" }));
    render(<FilesServices />);

    expect(screen.getByTestId("console-more-files-service-web").textContent).toBe(
      "webweb.tailnet.ts.net",
    );
    fireEvent.click(screen.getByTestId("console-more-files-service-web"));
    expect(spies.openBrowserTarget).toHaveBeenCalledWith("https://web.tailnet.ts.net");
  });

  it("renders nothing when no script answers on an address", () => {
    scripts.push(service({ lifecycle: "stopped" }), service({ type: "script" }));
    render(<FilesServices />);

    expect(screen.queryByTestId("console-more-files-services")).toBeNull();
  });
});
