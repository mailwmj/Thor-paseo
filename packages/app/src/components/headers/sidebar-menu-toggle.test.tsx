import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { __setThorDualActiveForTest } from "@/dual-top-clean";
import { SidebarMenuToggle, WindowSidebarMenuToggle } from "./sidebar-menu-toggle";

vi.mock("react-native", () => ({
  View: "div",
  Platform: { OS: "web", select: (v: Record<string, unknown>) => v.web },
}));
vi.mock("react-native-unistyles", () => ({
  StyleSheet: {
    create: (fn: (theme: unknown) => unknown) =>
      fn({ spacing: { 2: 8 }, iconSize: { md: 16 }, borderRadius: { full: 99 }, colors: {} }),
  },
  withUnistyles: (component: unknown) => component,
}));
vi.mock("@/constants/layout", () => ({ useIsCompactFormFactor: () => true }));
vi.mock("@/utils/desktop-window", () => ({
  useOwnsWindowChromeCorner: () => true,
  useHasWindowChromeObstruction: () => false,
}));
vi.mock("@/stores/panel-store", () => ({
  usePanelStore: (selector: (state: unknown) => unknown) =>
    selector({ toggleAgentListForLayout: () => {} }),
  selectIsAgentListOpen: () => false,
}));
vi.mock("@/utils/shortcut-platform", () => ({ getShortcutOs: () => "non-mac" }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (s: string) => s }) }));
vi.mock("./header-toggle-button", () => ({
  HeaderToggleButton: () => <button type="button">sidebar</button>,
  headerIconSlotStyle: { slot: {} },
}));
vi.mock("@/components/ui/icon-button-chrome", () => ({
  extraMutedIconColorMapping: {},
  mutedIconColorMapping: {},
  iconButtonChromeGlyphSize: () => 16,
}));

afterEach(() => __setThorDualActiveForTest(null));
describe.each([SidebarMenuToggle, WindowSidebarMenuToggle])("sidebar toggle", (Toggle) => {
  it("hides in dual mode", () => {
    __setThorDualActiveForTest(true);
    expect(renderToStaticMarkup(<Toggle />)).toBe("");
  });
  it("renders in single-screen mode", () => {
    __setThorDualActiveForTest(false);
    expect(renderToStaticMarkup(<Toggle />)).toContain("sidebar");
  });
});
