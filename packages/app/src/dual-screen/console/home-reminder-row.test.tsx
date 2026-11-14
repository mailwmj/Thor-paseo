/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { LayoutChangeEvent, ScrollView } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const scrollHookMock = vi.hoisted(() => ({
  latest: null as {
    scrollRef: React.RefObject<ScrollView | null>;
    scrollProps: {
      onLayout?: (event: LayoutChangeEvent) => void;
      onContentSizeChange?: (w: number, h: number) => void;
    };
  } | null,
}));

vi.mock("@/components/ui/focus-scroll", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/ui/focus-scroll")>();
  return {
    ...actual,
    useFocusScroll: (...args: Parameters<typeof actual.useFocusScroll>) => {
      const result = actual.useFocusScroll(...args);
      scrollHookMock.latest = result;
      return result;
    },
  };
});

const navigateToAgentMock = vi.fn();
vi.mock("@/utils/navigate-to-agent", () => ({
  navigateToAgent: (args: unknown) => navigateToAgentMock(args),
}));

vi.mock("@/contexts/toast-context", () => ({
  useToast: () => ({ show: vi.fn(), error: vi.fn(), copied: vi.fn() }),
}));

vi.mock("@/contexts/toast-api-context", () => ({
  useToast: () => ({ show: vi.fn(), error: vi.fn(), copied: vi.fn() }),
}));

vi.mock("@/components/workspace-rename-modal", () => ({
  WorkspaceRenameModal: () => null,
}));

// The workspace menu's own internals (its items, its sub-pages) are upstream's; this suite is the
// row's wiring — that the row hands its menu the open state the pad's hold sets, and the one item
// this screen adds. The stand-in draws those two facts and nothing else.
vi.mock("@/components/sidebar/sidebar-workspace-menu", async () => {
  // The added item is a real menu row, so it needs the menu's context; the stand-in supplies just
  // that much of it.
  const { MenuRoot } = await import("@/components/ui/menu");
  const { useCallback } = await import("react");
  function SidebarWorkspaceMenu({
    open,
    onOpenChange,
    extraItems,
    triggerTestID,
  }: {
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    extraItems?: React.ReactNode;
    triggerTestID?: string;
  }) {
    const handleClick = useCallback(() => onOpenChange?.(true), [onOpenChange]);
    return (
      <div
        data-testid={triggerTestID}
        aria-expanded={open ? "true" : "false"}
        onClick={handleClick}
      >
        {open ? (
          <div data-testid="stub-workspace-menu">
            <MenuRoot>{extraItems}</MenuRoot>
          </div>
        ) : null}
      </div>
    );
  }
  return { SidebarWorkspaceMenu };
});

vi.mock("react-i18next", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    useTranslation: () => ({
      t: (key: string) =>
        ({
          "console.conversation.openOnTop": "上屏打开",
          "sidebar.workspace.actions.menu": "工作区操作",
          "console.reminder.needsApproval": "等你审批",
          "console.time.now": "刚刚",
        })[key] ?? key,
    }),
  };
});

vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

if (typeof Element !== "undefined" && !Element.prototype.animate) {
  Element.prototype.animate = () => ({ startTime: 0, cancel: () => {} }) as unknown as Animation;
}

import type { WorkspaceDescriptor } from "@/stores/session-store";
import { createSidebarWorkspaceEntry } from "@/hooks/sidebar-workspaces-view-model";
import { HomeReminderRow, reminderRowFocusId } from "./home-reminder-row";
import { thorFocus } from "../focus/focus-store";
import { ThorFocusScope } from "../focus/thor-focus-scope";
import { LowerScrollView } from "../keys/lower-scroll-sink";
import type { ConsoleReminder } from "./reminders-model";
import { openThorRowMenu } from "./row-menu";

const REMINDER: ConsoleReminder = {
  id: "srv-1:ag-1",
  serverId: "srv-1",
  agentId: "ag-1",
  workspaceId: "ws-1",
  bucket: "needs_input",
  projectName: "PaseoCore",
  agentName: "Fixer",
  needsInputKind: "approval",
  timestamp: new Date("2026-11-08T10:00:00Z"),
};

const SECOND_REMINDER: ConsoleReminder = {
  ...REMINDER,
  id: "srv-1:ag-2",
  agentId: "ag-2",
};

function workspaceEntry() {
  const workspace: WorkspaceDescriptor = {
    id: "ws-1",
    name: "main",
    projectId: "proj-1",
    projectDisplayName: "PaseoCore",
    projectRootPath: "/repo/p1",
    workspaceDirectory: "/repo/ws/1",
    projectKind: "git",
    workspaceKind: "local_checkout",
    status: "needs_input",
    statusEnteredAt: null,
    archivingAt: null,
    diffStat: null,
    scripts: [],
    createdAt: null,
    lastUserMessageAt: null,
  };
  return createSidebarWorkspaceEntry({ serverId: "srv-1", workspace });
}

/** The row with its workspace known, which is the case that carries a menu. */
const REMINDER_WITH_WORKSPACE: ConsoleReminder = { ...REMINDER, workspaceEntry: workspaceEntry() };

/** `aria-expanded` is how the menu engine's trigger says its surface is up. */
function isMenuOpen(container: HTMLElement, triggerTestId: string): boolean {
  const trigger = container.querySelector(`[data-testid="${triggerTestId}"]`);
  return trigger?.getAttribute("aria-expanded") === "true";
}

describe("HomeReminderRow", () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  beforeEach(() => {
    navigateToAgentMock.mockClear();
    scrollHookMock.latest = null;
    thorFocus.reset();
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

  it("carries the workspace's own menu when the reminder names its workspace", () => {
    act(() => {
      root?.render(<HomeReminderRow reminder={REMINDER_WITH_WORKSPACE} />);
    });

    expect(
      container?.querySelector('[data-testid="console-reminder-menu-srv-1:ag-1"]'),
    ).not.toBeNull();
  });

  it("has no menu to carry when the agent is in no known workspace", () => {
    act(() => {
      root?.render(<HomeReminderRow reminder={REMINDER} />);
    });

    expect(container?.querySelector('[data-testid="console-reminder-menu-srv-1:ag-1"]')).toBeNull();
    // The pad's hold finds nothing there, so A stays the row's own press.
    expect(openThorRowMenu(reminderRowFocusId(REMINDER.id))).toBe(false);
  });

  it("opens that menu from the pad's hold on the row, with open-on-top at its head", () => {
    act(() => {
      root?.render(<HomeReminderRow reminder={REMINDER_WITH_WORKSPACE} />);
    });

    expect(isMenuOpen(container!, "console-reminder-menu-srv-1:ag-1")).toBe(false);

    act(() => {
      expect(openThorRowMenu(reminderRowFocusId(REMINDER.id))).toBe(true);
    });

    expect(isMenuOpen(container!, "console-reminder-menu-srv-1:ag-1")).toBe(true);
    const menu = container?.querySelector('[data-testid="stub-workspace-menu"]');
    expect(menu).not.toBeNull();
    expect(
      menu?.querySelector('[data-testid="console-reminder-open-on-top-srv-1:ag-1"]'),
    ).not.toBeNull();
  });

  it("opens the same menu from its kebab", () => {
    act(() => {
      root?.render(<HomeReminderRow reminder={REMINDER_WITH_WORKSPACE} />);
    });

    act(() => {
      container
        ?.querySelector('[data-testid="console-reminder-menu-srv-1:ag-1"]')
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(isMenuOpen(container!, "console-reminder-menu-srv-1:ag-1")).toBe(true);
  });

  it("keeps the row's own press", () => {
    const onPress = vi.fn();
    act(() => {
      root?.render(<HomeReminderRow reminder={REMINDER} onPress={onPress} />);
    });

    act(() => {
      container
        ?.querySelector('[data-testid="home-reminder-row-srv-1:ag-1"]')
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(onPress).toHaveBeenCalledTimes(1);
    expect(navigateToAgentMock).not.toHaveBeenCalled();
  });

  it("reveals an off-screen reminder row into LowerScrollView when D-pad focus moves onto it", () => {
    act(() => {
      root?.render(
        <ThorFocusScope root>
          <LowerScrollView>
            <HomeReminderRow reminder={REMINDER} />
            <HomeReminderRow reminder={SECOND_REMINDER} />
          </LowerScrollView>
        </ThorFocusScope>,
      );
    });

    const scroll = scrollHookMock.latest;
    if (!scroll) throw new Error("expected LowerScrollView to invoke useFocusScroll");
    const scrollTo = vi.fn();
    scroll.scrollRef.current = {
      scrollTo,
      getNativeScrollRef: () => ({
        measureInWindow: (callback: (x: number, y: number, w: number, h: number) => void) =>
          callback(0, 80, 0, 400),
      }),
    } as unknown as ScrollView;
    act(() => {
      scroll.scrollProps.onLayout?.({} as unknown as LayoutChangeEvent);
      scroll.scrollProps.onContentSizeChange?.(0, 1000);
    });

    // Place the first row inside [80, 480] and the second row past the bottom fold.
    act(() => {
      thorFocus.setRect(reminderRowFocusId(REMINDER.id), { x: 20, y: 100, width: 400, height: 60 });
      thorFocus.setRect(reminderRowFocusId(SECOND_REMINDER.id), {
        x: 20,
        y: 520,
        width: 400,
        height: 60,
      });
    });

    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe(reminderRowFocusId(REMINDER.id));
    expect(scrollTo).not.toHaveBeenCalled();

    // Stepping D-pad down onto the off-screen row asks LowerScrollView to scroll it into view
    // with the 16dp reveal margin: 580 - (80 + 400 - 16) = 116.
    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe(reminderRowFocusId(SECOND_REMINDER.id));
    expect(scrollTo).toHaveBeenCalledWith({ y: 116, animated: false });
  });
});
