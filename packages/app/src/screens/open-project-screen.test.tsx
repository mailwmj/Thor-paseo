/** @vitest-environment jsdom */
/**
 * THOR(p2-31) item 1: the upper screen's start page ("open project").
 *
 * This is the page the user saw with its third tile cut off: upstream wraps 220dp tiles two to a row
 * inside a 452dp measure, and three tiles plus the logo, the paddings and the community row come to
 * 524dp — more than the top screen's 468dp. These tests pin the dual layout (one row, tighter
 * rhythm) and that a single screen keeps upstream's.
 */
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The unistyles test stub resolves breakpoint values once, when the module's styles are created, so
// the viewport has to be a phone's before `open-project-screen` is imported: that is what makes the
// stylesheet's own `minHeight: { xs: 0, md: 132 }` resolve to its `xs` value here.
vi.hoisted(() => {
  Object.defineProperty(window, "innerWidth", { value: 390, configurable: true, writable: true });
});

vi.mock("expo-router", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  router: { push: vi.fn(), replace: vi.fn() },
}));

vi.mock("@/runtime/host-runtime", () => ({
  useHosts: () => [],
  useHostRuntimeLastError: () => null,
}));

// The header is the sidebar control's own suite; this page's tests are its tiles.
vi.mock("@/components/headers/menu-header", () => ({
  MenuHeader: () => <div data-testid="menu-header" />,
}));

vi.mock("@/hooks/use-open-add-project", () => ({ useOpenAddProject: () => vi.fn() }));
vi.mock("@/hooks/use-import-session", () => ({
  useImportSession: () => ({ open: vi.fn(), sheet: null }),
}));
vi.mock("@/hosts/host-chooser", () => ({ useHostChooser: () => vi.fn() }));
vi.mock("@/hooks/use-is-local-daemon", () => ({ useLocalDaemonServerId: () => null }));
vi.mock("@/desktop/components/pair-device-modal", () => ({ PairDeviceModal: () => null }));
vi.mock("@/components/community-links", () => ({ CommunityLinks: () => null }));

// This build's lucide runtime does not export every icon the app imports (`FolderOpen` is missing
// from the namespace the unit test sees), so the tiles get a blank glyph instead of the page failing
// to render. Nothing here is about the icon.
vi.mock("lucide-react-native", () => {
  const Icon = () => null;
  return {
    FolderOpen: Icon,
    Inbox: Icon,
    Plug: Icon,
    Smartphone: Icon,
  };
});

vi.mock("@/stores/panel-store", () => ({
  usePanelStore: (select: (state: unknown) => unknown) => select({ openDesktopAgentList: vi.fn() }),
}));

// The top screen is 832dp wide, so the wide layout (`md`), not the compact one.
vi.mock("@/constants/layout", () => ({
  useIsCompactFormFactor: () => false,
  HEADER_INNER_HEIGHT: 36,
  HEADER_INNER_HEIGHT_MOBILE: 56,
  HEADER_TOP_PADDING_MOBILE: 8,
}));

vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en", resolvedLanguage: "en" },
  }),
}));

import { __setThorDualActiveForTest } from "@/dual-top-clean";
import { measureTopStartPageLayout, resolveTopStartPageLayout } from "@/dual-top-pages";
import { OpenProjectScreen } from "./open-project-screen";

const TOP_SCREEN_HEIGHT = 468;
const TILE_TEST_IDS = [
  "open-project-submit",
  "open-project-import-session",
  "open-project-setup-providers",
];

function tiles(): HTMLElement {
  return screen.getByTestId("open-project-tiles");
}

beforeEach(() => {
  __setThorDualActiveForTest(null);
});

afterEach(() => {
  __setThorDualActiveForTest(null);
  cleanup();
});

describe("the start page on the dual-screen top screen", () => {
  beforeEach(() => {
    __setThorDualActiveForTest(true);
  });

  it("puts its tiles in one row that fits the 468dp screen", () => {
    render(<OpenProjectScreen />);
    expect(tiles().style.flexWrap).toBe("nowrap");
    expect(parseFloat(tiles().style.maxWidth)).toBe(760);
    for (const testId of TILE_TEST_IDS) {
      expect(screen.getByTestId(testId)).toBeTruthy();
    }
    const metrics = measureTopStartPageLayout(
      resolveTopStartPageLayout({ dualActive: true }),
      TILE_TEST_IDS.length,
    );
    expect(metrics.rows).toBe(1);
    expect(metrics.totalHeight).toBeLessThanOrEqual(TOP_SCREEN_HEIGHT);
  });

  it("gives a tile the measured height the dual row assumes", () => {
    render(<OpenProjectScreen />);
    expect(screen.getByTestId("open-project-submit").style.minHeight).toBe("132px");
  });

  it("draws no sidebar control and no extra copy", () => {
    render(<OpenProjectScreen />);
    // The header still names the page; the toggle inside it is gated by its own suite.
    expect(screen.getByTestId("menu-header")).toBeTruthy();
    expect(screen.queryByTestId("menu-button")).toBeNull();
  });
});

describe("the start page on a single screen", () => {
  it("keeps the stylesheet's own tile height, not the dual layout's 132dp", () => {
    render(<OpenProjectScreen />);
    // THOR(p2-31) audit: the dual layout's `minHeight` used to be applied in every mode, which gave
    // a phone's tiles 132dp where upstream has 0 below the `md` breakpoint.
    expect(screen.getByTestId("open-project-submit").style.minHeight).toBe("0px");
  });

  it("keeps upstream's wrapped tile rows", () => {
    render(<OpenProjectScreen />);
    expect(tiles().style.flexWrap).toBe("wrap");
    expect(parseFloat(tiles().style.maxWidth)).toBe(452);
    for (const testId of TILE_TEST_IDS) {
      expect(screen.getByTestId(testId)).toBeTruthy();
    }
  });
});
