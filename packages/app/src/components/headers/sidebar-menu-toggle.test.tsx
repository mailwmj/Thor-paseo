/** @vitest-environment jsdom */
/**
 * THOR(p2-31) item 3: the sidebar control is not on the dual-screen top screen.
 *
 * The top screen keeps no sidebar, so pressing its menu button was swallowed (`app/_layout.tsx`
 * refuses the toggle in dual-screen mode) while the icon still read as an offer. Both entry points
 * — the header's and the window chrome's — now return nothing there, and both render as before on a
 * single screen.
 */
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./header-toggle-button", () => ({
  HeaderToggleButton: ({ testID }: { testID?: string }) => (
    <div data-testid={testID ?? "header-toggle-button"} />
  ),
  headerIconSlotStyle: { slot: {} },
}));

vi.mock("@/utils/desktop-window", () => ({
  useOwnsWindowChromeCorner: () => true,
  useHasWindowChromeObstruction: () => false,
}));

// The wide layout the top screen uses (832dp is `md`, not compact).
vi.mock("@/constants/layout", () => ({ useIsCompactFormFactor: () => false }));

vi.mock("@/stores/panel-store", () => ({
  selectIsAgentListOpen: () => false,
  usePanelStore: (select: (state: unknown) => unknown) =>
    select({ toggleAgentListForLayout: vi.fn() }),
}));

vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en", resolvedLanguage: "en" },
  }),
}));

vi.mock("@/utils/shortcut-platform", () => ({ getShortcutOs: () => "linux" }));

vi.mock("@/components/ui/icon-button-chrome", () => ({
  extraMutedIconColorMapping: {},
  iconButtonChromeGlyphSize: () => 20,
  mutedIconColorMapping: {},
}));

import { __setThorDualActiveForTest } from "@/dual-top-clean";
import { SidebarMenuToggle, WindowSidebarMenuToggle } from "./sidebar-menu-toggle";

beforeEach(() => {
  __setThorDualActiveForTest(null);
});

afterEach(() => {
  __setThorDualActiveForTest(null);
  cleanup();
});

describe("the sidebar control in dual-screen mode", () => {
  beforeEach(() => {
    __setThorDualActiveForTest(true);
  });

  it("is not drawn in a header", () => {
    render(<SidebarMenuToggle />);
    expect(screen.queryByTestId("menu-button")).toBeNull();
  });

  it("is not drawn in the window chrome either", () => {
    render(<WindowSidebarMenuToggle />);
    expect(screen.queryByTestId("menu-button")).toBeNull();
  });
});

describe("the sidebar control on a single screen", () => {
  it("still opens the sidebar from a header", () => {
    render(<SidebarMenuToggle />);
    expect(screen.getByTestId("menu-button")).toBeTruthy();
  });

  it("still opens the sidebar from the window chrome", () => {
    render(<WindowSidebarMenuToggle />);
    expect(screen.getByTestId("menu-button")).toBeTruthy();
  });
});
