/** @vitest-environment jsdom */
import React from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { PortalProvider } from "@gorhom/portal";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { darkMidnightTheme, darkTheme, lightTheme, type Theme } from "@/styles/theme";
import { hexColorWithAlpha } from "@/utils/color";
import type { SpeechHandlers } from "../native-contract";

type AnyStyle = Record<string, unknown>;

const UNI_RECOMPUTE = Symbol("uni-recompute");

function attachRecompute(style: AnyStyle, recompute: () => AnyStyle): AnyStyle {
  Object.defineProperty(style, UNI_RECOMPUTE, {
    value: recompute,
    enumerable: false,
    configurable: true,
  });
  return style;
}

function resolveStyleEntry(entry: unknown): AnyStyle | null {
  if (!entry || typeof entry !== "object") return null;
  const typed = entry as AnyStyle & { [UNI_RECOMPUTE]?: () => AnyStyle };
  return typeof typed[UNI_RECOMPUTE] === "function" ? typed[UNI_RECOMPUTE]() : typed;
}

function resolveLiveStyle(style: unknown): unknown {
  if (Array.isArray(style)) return style.map((item) => resolveLiveStyle(item));
  return resolveStyleEntry(style) ?? style;
}

function hexToRgbCss(hex: string): string {
  const clean = hex.replace("#", "");
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return `rgb(${r}, ${g}, ${b})`;
}

function normalizeCssColor(color: string): string {
  const rgba = color.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*1(?:\.0+)?)?\s*\)$/);
  return rgba ? `rgb(${rgba[1]}, ${rgba[2]}, ${rgba[3]})` : color;
}

const themeHarness = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  let currentTheme = null as unknown as Theme;
  let epoch = 0;

  return {
    setTheme(theme: Theme) {
      currentTheme = theme;
      epoch += 1;
      listeners.forEach((listener) => listener());
    },
    getTheme(): Theme {
      return currentTheme;
    },
    createStyleSheet<T extends Record<string, AnyStyle>>(factory: (theme: Theme) => T): T {
      const sheet = { epoch: -1, cache: {} as Record<string, AnyStyle> };

      return new Proxy({} as T, {
        get(_target, prop: string) {
          if (sheet.epoch !== epoch) {
            const built = factory(currentTheme);
            sheet.cache = Object.fromEntries(
              Object.entries(built).map(([key, val]) => [
                key,
                attachRecompute({ ...val }, () => factory(currentTheme)[key] ?? {}),
              ]),
            );
            sheet.epoch = epoch;
          }
          return sheet.cache[prop];
        },
      });
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    latestMicProps: null as Record<string, unknown> | null,
    latestAlertProps: null as Record<string, unknown> | null,
    handlers: null as SpeechHandlers | null,
  };
});

vi.mock("react-native", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-native")>();

  function withShadowUpdates<P extends { style?: unknown }>(
    Component: React.ComponentType<P>,
  ): React.ComponentType<P> {
    return (props: P) => {
      // Mirrors C++ ShadowRegistry: initial mount paints `props.style` verbatim (freezing any
      // stale `useMemo` reference), and only subsequent `setTheme` calls recompute mounted nodes.
      const [themeUpdated, setThemeUpdated] = React.useState(false);
      React.useEffect(() => {
        return themeHarness.subscribe(() => setThemeUpdated(true));
      }, []);
      const style = themeUpdated ? resolveLiveStyle(props.style) : props.style;
      return React.createElement(Component, { ...props, style });
    };
  }

  return {
    ...actual,
    View: withShadowUpdates(actual.View as React.ComponentType<Record<string, unknown>>),
    Text: withShadowUpdates(actual.Text as React.ComponentType<Record<string, unknown>>),
  };
});

vi.mock("react-native-unistyles", () => ({
  StyleSheet: {
    create: <T extends Record<string, AnyStyle>>(input: T | ((theme: Theme) => T)) =>
      typeof input === "function" ? themeHarness.createStyleSheet(input) : input,
  },
  withUnistyles: <T extends React.ComponentType<Record<string, unknown>>>(
    Component: T,
    mappings?: (theme: Theme) => Record<string, unknown>,
  ) => {
    return (
      props: Record<string, unknown> & { uniProps?: (theme: Theme) => Record<string, unknown> },
    ) => {
      const theme = React.useSyncExternalStore(
        themeHarness.subscribe,
        themeHarness.getTheme,
        themeHarness.getTheme,
      );
      const { uniProps, ...rest } = props;
      const mapped = {
        ...(mappings ? mappings(theme) : {}),
        ...(uniProps ? uniProps(theme) : {}),
      };
      return React.createElement(Component, { ...mapped, ...rest });
    };
  },
  useUnistyles: () => ({ theme: themeHarness.getTheme() }),
}));

vi.mock("react-native-reanimated", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useAnimatedStyle: (factory: () => unknown) => factory(),
  useFrameCallback: () => ({ setActive: () => {}, isActive: false, callbackId: 0 }),
}));

vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("lucide-react-native", () => ({
  Mic: (props: Record<string, unknown>) => {
    themeHarness.latestMicProps = props;
    return React.createElement("span", { "data-testid": "lucide-mic", "data-color": props.color });
  },
  CircleAlert: (props: Record<string, unknown>) => {
    themeHarness.latestAlertProps = props;
    return React.createElement("span", {
      "data-testid": props.testID ?? "lucide-circle-alert",
      "data-color": props.color,
    });
  },
  LucideProvider: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock("expo-haptics", () => ({
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
  impactAsync: vi.fn(() => Promise.resolve()),
}));

vi.mock("../native", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  isSpeechSupported: () => true,
  subscribeSpeech: (handlers: SpeechHandlers) => {
    themeHarness.handlers = handlers;
    return () => {
      themeHarness.handlers = null;
    };
  },
  startSpeech: () => Promise.resolve(true),
  stopSpeech: vi.fn(),
  cancelSpeech: vi.fn(),
}));

import {
  BOTTOM_SURFACE_PORTAL_HOST,
  FloatingPanelPortalHost,
} from "@/components/ui/floating-panel-portal";
import { BottomVoiceOverlay } from "./bottom-voice-overlay";
import { OVERLAY_SHOW_DELAY_MS } from "./bottom-voice-overlay-model";
import {
  cancelSpeechSession,
  clearSpeechOverlayError,
  registerSpeechSink,
  startSpeechSession,
  stopSpeechSession,
} from "./speech-session";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

async function settle(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

describe("BottomVoiceOverlay theme reactivity", () => {
  let unregister: (() => void) | null = null;

  beforeEach(() => {
    themeHarness.setTheme(lightTheme);
    themeHarness.latestMicProps = null;
    themeHarness.latestAlertProps = null;
    unregister = registerSpeechSink(
      {
        read: () => ({ text: "", caret: 0 }),
        write: () => {},
      },
      () => {},
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    unregister?.();
    unregister = null;
    cancelSpeechSession();
    clearSpeechOverlayError();
  });

  it("picks up the dark theme even when pre-mounted idle during initial light startup", async () => {
    vi.useFakeTimers();
    // Pre-mounted hidden under adaptive light startup before AppearanceProvider applies persisted dark.
    render(
      <PortalProvider>
        <FloatingPanelPortalHost name={BOTTOM_SURFACE_PORTAL_HOST} />
        <BottomVoiceOverlay />
      </PortalProvider>,
    );
    const preMountedCard = screen.getByTestId("bottom-voice-overlay-card");
    const preMountedCanvas = screen.getByTestId("bottom-voice-overlay-canvas");
    expect(getComputedStyle(screen.getByTestId("bottom-voice-overlay")).opacity).toBe("0");

    // Persisted dark theme loads asynchronously while the overlay is still idle.
    await act(async () => {
      themeHarness.setTheme(darkTheme);
    });

    await act(async () => {
      startSpeechSession({ source: "y" });
      await settle();
      vi.advanceTimersByTime(OVERLAY_SHOW_DELAY_MS);
    });

    // Must keep the pre-mounted nodes and use darkTheme tokens, never frozen lightTheme tokens.
    const card = screen.getByTestId("bottom-voice-overlay-card");
    const canvas = screen.getByTestId("bottom-voice-overlay-canvas");
    expect(card).toBe(preMountedCard);
    expect(canvas).toBe(preMountedCanvas);
    expect(normalizeCssColor(getComputedStyle(card).backgroundColor)).toBe(
      hexToRgbCss(darkTheme.colors.surface1),
    );
    expect(normalizeCssColor(getComputedStyle(card).borderTopColor)).toBe(
      hexToRgbCss(darkTheme.colors.border),
    );
    expect(getComputedStyle(card).borderTopWidth).toBe("1px");

    const linear = canvas.querySelector('[data-skia="LinearGradient"]');
    const radials = canvas.querySelectorAll('[data-skia="RadialGradient"]');
    expect(linear?.getAttribute("data-colors")).toBe(
      JSON.stringify([darkTheme.colors.accentBright, darkTheme.colors.accent]),
    );
    expect(radials[0]?.getAttribute("data-colors")).toBe(
      JSON.stringify([
        hexColorWithAlpha(darkTheme.colors.accentBright, 0.25),
        hexColorWithAlpha(darkTheme.colors.accent, 0.16),
        hexColorWithAlpha(darkTheme.colors.accent, 0.04),
        hexColorWithAlpha(darkTheme.colors.accent, 0),
      ]),
    );
    expect(themeHarness.latestMicProps?.color).toBe(darkTheme.colors.foregroundMuted);
  });

  it("tracks Skia radial glow, bar gradient, card surface, and error danger tokens across themes", async () => {
    vi.useFakeTimers();
    themeHarness.setTheme(darkMidnightTheme);

    render(
      <PortalProvider>
        <FloatingPanelPortalHost name={BOTTOM_SURFACE_PORTAL_HOST} />
        <BottomVoiceOverlay />
      </PortalProvider>,
    );

    await act(async () => {
      startSpeechSession({ source: "mic" });
      await settle();
      vi.advanceTimersByTime(OVERLAY_SHOW_DELAY_MS);
    });

    const card = screen.getByTestId("bottom-voice-overlay-card");
    const canvas = screen.getByTestId("bottom-voice-overlay-canvas");
    expect(getComputedStyle(card).backgroundColor).toBe(
      hexToRgbCss(darkMidnightTheme.colors.surface1),
    );
    expect(canvas.querySelector('[data-skia="LinearGradient"]')?.getAttribute("data-colors")).toBe(
      JSON.stringify([darkMidnightTheme.colors.accentBright, darkMidnightTheme.colors.accent]),
    );
    expect(
      canvas.querySelectorAll('[data-skia="RadialGradient"]')[0]?.getAttribute("data-colors"),
    ).toBe(
      JSON.stringify([
        hexColorWithAlpha(darkMidnightTheme.colors.accentBright, 0.25),
        hexColorWithAlpha(darkMidnightTheme.colors.accent, 0.16),
        hexColorWithAlpha(darkMidnightTheme.colors.accent, 0.04),
        hexColorWithAlpha(darkMidnightTheme.colors.accent, 0),
      ]),
    );

    // Live theme switch to light while visible updates surface, Skia glow alpha stops, and bar gradient.
    await act(async () => {
      themeHarness.setTheme(lightTheme);
    });
    expect(getComputedStyle(card).backgroundColor).toBe(hexToRgbCss(lightTheme.colors.surface1));
    expect(canvas.querySelector('[data-skia="LinearGradient"]')?.getAttribute("data-colors")).toBe(
      JSON.stringify([lightTheme.colors.accentBright, lightTheme.colors.accent]),
    );
    expect(
      canvas.querySelectorAll('[data-skia="RadialGradient"]')[0]?.getAttribute("data-colors"),
    ).toBe(
      JSON.stringify([
        hexColorWithAlpha(lightTheme.colors.accentBright, 0.16),
        hexColorWithAlpha(lightTheme.colors.accent, 0.08),
        hexColorWithAlpha(lightTheme.colors.accent, 0.015),
        hexColorWithAlpha(lightTheme.colors.accent, 0),
      ]),
    );

    // Processing dims the accent glow while keeping theme-owned bar gradient and muted hint.
    await act(async () => {
      stopSpeechSession();
    });
    expect(screen.getByTestId("bottom-voice-overlay-hint").textContent).toBe(
      "message.speech.recognizing",
    );
    expect(getComputedStyle(screen.getByTestId("bottom-voice-overlay-hint")).color).toBe(
      hexToRgbCss(lightTheme.colors.foregroundMuted),
    );

    // Error state switches back to dark and verifies statusDanger on icon, text, bar fill, and glow.
    await act(async () => {
      themeHarness.setTheme(darkTheme);
      themeHarness.handlers?.onError({ code: "no-speech" });
      themeHarness.handlers?.onEnd();
    });
    expect(themeHarness.latestAlertProps?.color).toBe(darkTheme.colors.statusDanger);
    expect(getComputedStyle(screen.getByTestId("bottom-voice-overlay-error")).color).toBe(
      hexToRgbCss(darkTheme.colors.statusDanger),
    );
    expect(canvas.querySelector('[data-skia="LinearGradient"]')?.getAttribute("data-colors")).toBe(
      JSON.stringify([darkTheme.colors.statusDanger, darkTheme.colors.statusDanger]),
    );
    expect(
      canvas.querySelectorAll('[data-skia="RadialGradient"]')[1]?.getAttribute("data-colors"),
    ).toBe(
      JSON.stringify([
        hexColorWithAlpha(darkTheme.colors.statusDanger, 0.22),
        hexColorWithAlpha(darkTheme.colors.statusDanger, 0.1),
        hexColorWithAlpha(darkTheme.colors.statusDanger, 0),
      ]),
    );
  });
});
