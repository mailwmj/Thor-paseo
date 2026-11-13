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

vi.mock("@/contexts/toast-context", () => ({
  useToast: () => ({ show: vi.fn(), error: vi.fn(), copied: vi.fn() }),
}));

vi.mock("@/components/workspace-rename-modal", () => ({
  WorkspaceRenameModal: () => null,
}));

vi.mock("react-i18next", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    useTranslation: () => ({
      t: (key: string) => (key === "console.conversation.openOnTop" ? "上屏打开" : key),
    }),
  };
});

vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

import { MenuRoot } from "@/components/ui/menu";
import { ConsoleOpenOnTopMenuItem } from "./workspace-menu-button";

/**
 * THOR(ux-11 C): the one item the lower screen adds to the workspace's own menu. It is a menu row
 * like any other, so it runs its action through the menu's `selectItem` — that is what closes the
 * surface and, on iOS, what waits for it to go away.
 */
describe("ConsoleOpenOnTopMenuItem", () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  beforeEach(() => {
    navigateToAgentMock.mockClear();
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

  it("opens that agent on the upper screen", () => {
    act(() => {
      root?.render(
        <MenuRoot>
          <ConsoleOpenOnTopMenuItem
            serverId="srv-1"
            agentId="ag-1"
            workspaceId="ws-1"
            testID="open-on-top"
          />
        </MenuRoot>,
      );
    });

    const item = container?.querySelector('[data-testid="open-on-top"]');
    expect(item?.textContent).toBe("上屏打开");

    act(() => {
      item?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(navigateToAgentMock).toHaveBeenCalledWith({
      serverId: "srv-1",
      agentId: "ag-1",
      workspaceId: "ws-1",
    });
  });
});
