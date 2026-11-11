/** @vitest-environment jsdom */
/**
 * THOR(p2-31) item 1: the top screen's welcome page.
 *
 * The upstream page is a 565dp centred column and the top screen is 468dp tall, so its third card was
 * cut off by the bottom edge. These tests pin the two arrangements the layout model produces: the
 * dual one is a row of cards that fits, and the single-screen one is untouched.
 *
 * They also pin that no sidebar control is drawn there: on the top screen that button opened nothing
 * (dual-screen mode swallows the toggle), so it read as an offer that did nothing.
 */
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("expo-router", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  router: { push: vi.fn(), replace: vi.fn() },
}));

// The device is Android; the dual top screen is the same platform as the single-screen phone.
vi.mock("@/constants/platform", () => ({
  isWeb: false,
  isNative: true,
  isDev: false,
  isAndroid: true,
  isIOS: false,
  getIsElectron: () => false,
  getIsElectronMac: () => false,
  getIsElectronRuntime: () => false,
  getIsElectronRuntimeMac: () => false,
}));

vi.mock("@/constants/build-profile", () => ({ isFdroidBuild: false, isProfileBuild: false }));

vi.mock("@/desktop/host", () => ({
  isElectronRuntime: () => false,
  getIsElectron: () => false,
  getDesktopHost: () => null,
}));

vi.mock("@/runtime/host-runtime", () => ({
  useHosts: () => [],
  getHostRuntimeStore: () => ({
    subscribeAll: () => () => {},
    getSnapshot: () => null,
  }),
  isHostRuntimeConnected: () => false,
}));

vi.mock("@/hosts/add-host", () => ({ useAddHost: () => vi.fn() }));

vi.mock("@/utils/app-version", () => ({ resolveAppVersion: () => "0.0.0-test" }));

vi.mock("@/utils/open-external-url", () => ({ openExternalUrl: vi.fn() }));

vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en", resolvedLanguage: "en" },
  }),
}));

import { __setThorDualActiveForTest } from "@/dual-top-clean";
import { measureTopWelcomeLayout, resolveTopWelcomeLayout } from "@/dual-top-pages";
import { WelcomeScreen } from "./welcome-screen";

/** The top screen's height, in dp. */
const TOP_SCREEN_HEIGHT = 468;

function actionsContainer(): HTMLElement {
  return screen.getByTestId("welcome-actions");
}

/** The label of the primary card; `t` is stubbed to the key, so the text is the key itself. */
function actionLabel(): HTMLElement {
  return screen.getByText("pairing.connectionMethods.scanQr.title");
}

function versionLabel(): HTMLElement {
  return screen.getByText(/0\.0\.0-test/);
}

beforeEach(() => {
  __setThorDualActiveForTest(null);
});

afterEach(() => {
  __setThorDualActiveForTest(null);
  cleanup();
});

describe("WelcomeScreen on the dual-screen top screen", () => {
  beforeEach(() => {
    __setThorDualActiveForTest(true);
  });

  it("lays the action cards out in one row", () => {
    render(<WelcomeScreen />);
    expect(actionsContainer().style.flexDirection).toBe("row");
    // Every action of the device build is on screen, in the row it was measured for.
    for (const testId of [
      "welcome-scan-qr",
      "welcome-direct-connection",
      "welcome-paste-pairing-link",
    ]) {
      expect(screen.getByTestId(testId)).toBeTruthy();
    }
  });

  it("sizes the page so all three cards fit the 468dp screen", () => {
    render(<WelcomeScreen />);
    const metrics = measureTopWelcomeLayout(resolveTopWelcomeLayout({ dualActive: true }));
    expect(metrics.totalHeight).toBeLessThanOrEqual(TOP_SCREEN_HEIGHT);
    // The cards are the band between the copy and "settings", and they end inside the screen.
    expect(metrics.actions.end).toBeLessThan(TOP_SCREEN_HEIGHT);
    // The row the component draws is the measure the model accounted for.
    expect(parseFloat(actionsContainer().style.maxWidth)).toBe(720);
    // And the tightened rhythm the measurement assumed.
    expect(versionLabel().style.marginTop).toBe("16px");
  });

  it("shrinks a card's label inside the row it shares", () => {
    render(<WelcomeScreen />);
    // THOR(p2-31) audit: `flexShrink` used to sit on `styles.actionText` for every mode.
    expect(actionLabel().style.flexShrink).toBe("1");
  });

  it("draws no sidebar control", () => {
    render(<WelcomeScreen />);
    expect(screen.queryByTestId("menu-button")).toBeNull();
  });
});

describe("WelcomeScreen on a single screen", () => {
  it("keeps the upstream column", () => {
    render(<WelcomeScreen />);
    // No override at all: the actions block is the stylesheet's own, which is a column by default.
    expect(actionsContainer().style.flexDirection).not.toBe("row");
    expect(parseFloat(actionsContainer().style.maxWidth)).toBe(420);
  });

  it("leaves the card labels their upstream layout", () => {
    render(<WelcomeScreen />);
    // No `flexShrink` override: the label is the stylesheet's own text, as before P2-31.
    expect(actionLabel().style.flexShrink).toBe("");
  });

  it("keeps upstream's vertical rhythm", () => {
    render(<WelcomeScreen />);
    // `styles.versionLabel`'s own `spacing[6]`, not the dual layout's tighter 16dp.
    expect(versionLabel().style.marginTop).toBe("24px");
  });
});
