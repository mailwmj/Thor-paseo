/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __setThorDualActiveForTest } from "@/dual-top-clean";
import { PAD_ACTION_IDS, type AssignableKey } from "@/dual-screen/keys/pad-bindings";
import { createPadKeyRouter } from "@/dual-screen/keys/pad-key-router";
import { usePadBindingStore } from "@/dual-screen/keys/pad-binding-store";
import { thorFocus } from "@/dual-screen/focus/focus-store";

const captureTracker = vi.hoisted(() => ({
  calls: [] as Array<{
    onKey: (key: AssignableKey) => void;
    onCancel: () => void;
    stop: ReturnType<typeof vi.fn>;
  }>,
}));

const focusTracker = vi.hoisted(() => {
  let focused = true;
  const listeners = new Set<() => void>();
  return {
    getFocused: () => focused,
    setFocused: (next: boolean) => {
      if (focused === next) return;
      focused = next;
      for (const listener of listeners) listener();
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    reset: () => {
      focused = true;
      listeners.clear();
    },
  };
});

const scrollTracker = vi.hoisted(() => ({
  hasRef: false,
  hasScrollProps: false,
  getNativeScrollRef: null as
    | (() => {
        measureInWindow?: (
          cb: (x: number, y: number, width: number, height: number) => void,
        ) => void;
      } | null)
    | null,
  scrollProps: null as {
    onLayout?: (event: unknown) => void;
    onScroll?: (event: unknown) => void;
    onContentSizeChange?: (width: number, height: number) => void;
  } | null,
  scrollTo: vi.fn(),
}));

const routerMock = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  back: vi.fn(),
  canGoBack: vi.fn(() => false),
  navigate: vi.fn(),
  setParams: vi.fn(),
}));

vi.mock("@/dual-screen/keys/thor-key-host", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/dual-screen/keys/thor-key-host")>();
  return {
    ...actual,
    beginPadCapture: (onKey: (key: AssignableKey) => void, onCancel: () => void) => {
      const realStop = actual.beginPadCapture(onKey, onCancel);
      const stop = vi.fn(() => {
        realStop();
      });
      captureTracker.calls.push({ onKey, onCancel, stop });
      return stop;
    },
  };
});

vi.mock("react-native", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-native")>();
  const RealScrollView = actual.ScrollView;
  const WrappedScrollView = React.forwardRef(function WrappedScrollView(
    props: Record<string, unknown>,
    ref: React.Ref<unknown>,
  ) {
    scrollTracker.hasRef = ref !== null && ref !== undefined;
    scrollTracker.hasScrollProps =
      "onLayout" in props || "onScroll" in props || "onContentSizeChange" in props;
    scrollTracker.scrollProps = {
      onLayout: props.onLayout as ((event: unknown) => void) | undefined,
      onScroll: props.onScroll as ((event: unknown) => void) | undefined,
      onContentSizeChange: props.onContentSizeChange as
        | ((w: number, h: number) => void)
        | undefined,
    };
    const innerRef = React.useRef<{
      scrollTo?: (options: { y?: number }) => void;
      getNativeScrollRef?: () => {
        measureInWindow?: (
          cb: (x: number, y: number, width: number, height: number) => void,
        ) => void;
      } | null;
    } | null>(null);
    scrollTracker.getNativeScrollRef = () => innerRef.current?.getNativeScrollRef?.() ?? null;
    React.useImperativeHandle(ref, () => ({
      scrollTo: (options: { y?: number; animated?: boolean }) => {
        scrollTracker.scrollTo(options);
        innerRef.current?.scrollTo?.(options);
      },
      getNativeScrollRef: () => innerRef.current?.getNativeScrollRef?.() ?? null,
    }));
    return React.createElement(
      RealScrollView as unknown as React.ComponentType<Record<string, unknown>>,
      {
        ...props,
        ref: innerRef,
      },
    );
  });
  return {
    ...actual,
    ScrollView: WrappedScrollView,
  };
});

vi.mock("lucide-react-native", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  const StubIcon = () => null;
  return {
    ...actual,
    Bell: StubIcon,
    Boxes: StubIcon,
    Code2: StubIcon,
    Files: StubIcon,
    FolderGit2: StubIcon,
    Gauge: StubIcon,
    Keyboard: StubIcon,
    Network: StubIcon,
    Palette: StubIcon,
    Puzzle: StubIcon,
    Stethoscope: StubIcon,
  };
});

vi.mock("react-native-reanimated", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useReducedMotion: () => false,
  useAnimatedStyle: (factory: () => unknown) => factory(),
  useDerivedValue: (factory: () => unknown) => ({ value: factory() }),
  useSharedValue: (value: unknown) => ({ value }),
  withTiming: (value: unknown) => value,
  interpolateColor: (value: number, _input: number[], output: string[]) =>
    value >= 1 ? output[1] : output[0],
}));

vi.mock("expo-router", () => ({
  useRouter: () => routerMock,
}));

vi.mock("expo-router/react-navigation", () => {
  const useMockIsFocused = () =>
    React.useSyncExternalStore(
      focusTracker.subscribe,
      focusTracker.getFocused,
      focusTracker.getFocused,
    );
  return {
    useFocusEffect: (effect: () => void | (() => void)) => {
      const focused = useMockIsFocused();
      React.useEffect(() => {
        if (!focused) return;
        return effect();
      }, [focused, effect]);
    },
    useIsFocused: useMockIsFocused,
  };
});

vi.mock("@/keyboard", () => ({
  useHardwareKeyboardPresent: () => false,
  usesDesktopBindings: false,
  useOverlayRegistration: () => {},
  supportsConfigurableComposerSendKeys: false,
}));

vi.mock("@/hosts/add-host", () => ({
  useAddHost: () => vi.fn(),
}));

vi.mock("@/hooks/use-settings", () => ({
  useAppSettings: () => ({
    settings: {
      language: "en",
      sendBehavior: "queue",
      sendShortcut: "enter",
      chatDisplay: "full",
      autoExpandReasoning: false,
      chatOutlineEnabled: false,
    },
    isLoading: false,
    updateSettings: vi.fn(),
  }),
  useSettings: () => ({
    settings: { releaseChannel: "stable" },
    updateSettings: vi.fn(),
  }),
}));

vi.mock("@/runtime/host-runtime", () => ({
  useHosts: () => [],
  useHostRuntimeIsConnected: () => false,
  getHostRuntimeStore: vi.fn(),
}));

vi.mock("@/hooks/use-is-local-daemon", () => ({
  useLocalDaemonServerId: () => null,
}));

vi.mock("@/desktop/host", () => ({
  isElectronRuntime: () => false,
  getDesktopHost: () => null,
}));

vi.mock("@/desktop/updates/use-desktop-app-updater", () => ({
  useDesktopAppUpdater: () => ({
    isDesktopApp: false,
    statusText: "",
    availableUpdate: null,
    errorMessage: null,
    isChecking: false,
    isInstalling: false,
    checkForUpdates: vi.fn(),
    installUpdate: vi.fn(),
  }),
}));

vi.mock("@/desktop/hooks/use-enable-built-in-daemon-option", () => ({
  useEnableBuiltInDaemonOption: () => ({ visible: false, onPress: vi.fn() }),
}));

vi.mock("@/contexts/voice-context", () => ({
  useVoiceAudioEngineOptional: () => null,
}));

vi.mock("@/navigation/settings-presentation", () => ({
  selectSettingsHost: vi.fn(),
  useSettingsHostSelection: () => null,
  useSettingsSidebarScroll: () => ({}),
}));

vi.mock("@/navigation/settings-navigation", () => ({
  returnFromSettings: vi.fn(),
}));

vi.mock("@/constants/layout", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/constants/layout")>()),
  useIsCompactFormFactor: () => true,
}));

vi.mock("@/screens/projects-screen", () => ({ default: () => null }));
vi.mock("@/screens/project-settings-screen", () => ({ default: () => null }));
vi.mock("@/screens/settings/host-page", () => ({
  HostConnectionsPage: () => null,
  HostPairDevicePage: () => null,
  HostAgentsPage: () => null,
  HostSettingsPage: () => null,
  HostProvidersPage: () => null,
  HostUsagePage: () => null,
  HostWorkspacesPage: () => null,
  HostTerminalsPage: () => null,
}));
vi.mock("@/plugins/settings", () => ({ PluginSettingsContent: () => null }));
vi.mock("@/plugins/plugin-list", () => ({ usePluginDisplayName: () => undefined }));
vi.mock("@/screens/settings/plugins-page", () => ({ HostPluginsPage: () => null }));
vi.mock("@/screens/settings/metadata-generation-page", () => ({
  MetadataGenerationPage: () => null,
}));
vi.mock("@/screens/settings/voice/voice-page", () => ({ HostVoicePage: () => null }));
vi.mock("@/screens/settings/appearance/appearance-section", () => ({
  AppearanceSection: () => null,
}));
vi.mock("@/screens/settings/open-location/open-location-section", () => ({
  OpenLocationSection: () => null,
}));
vi.mock("@/screens/settings/terminal/terminal-section", () => ({
  TerminalSection: () => null,
}));
vi.mock("@/screens/settings/chat/chat-section", () => ({ ChatSection: () => null }));
vi.mock("@/screens/settings/sidebar/sidebar-nav-section", () => ({
  SidebarNavSection: () => null,
}));
vi.mock("@/screens/settings/general/sending-section", () => ({ SendingSection: () => null }));
vi.mock("@/screens/settings/keyboard-shortcuts-section", () => ({
  KeyboardShortcutsSection: () => null,
}));
vi.mock("@/screens/settings/editor-section", () => ({ EditorSection: () => null }));
vi.mock("@/screens/settings/files-section", () => ({ FilesSection: () => null }));
vi.mock("@/desktop/components/desktop-permissions-section", () => ({
  DesktopPermissionsSection: () => null,
}));
vi.mock("@/desktop/components/desktop-notifications-section", () => ({
  DesktopNotificationsSection: () => null,
}));
vi.mock("@/desktop/browser/settings/browser-data-section", () => ({
  BrowserDataSection: () => null,
}));
vi.mock("@/desktop/components/integrations-section", () => ({
  IntegrationsSection: () => null,
}));
vi.mock("@/onboarding", () => ({ useOpenOnboarding: () => null }));

vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useTranslation: () => ({
    t: (key: string, values?: Record<string, unknown>) => {
      const map: Record<string, string> = {
        "settings.sections.gamepad": "Gamepad",
        "settings.gamepad.title": "Gamepad",
        "settings.gamepad.swapAB": "Swap A/B",
        "settings.gamepad.capturing": "Press key...",
        "settings.gamepad.resetAll": "Reset all to default",
        "settings.gamepad.actions.send-to-top": "Send to top screen",
        "settings.gamepad.actions.focus-input": "Focus input",
        "settings.gamepad.actions.push-to-talk": "Push to talk",
        "settings.gamepad.actions.reminder-previous": "Previous pending conversation",
        "settings.gamepad.actions.reminder-next": "Next pending conversation",
        "settings.gamepad.actions.workspace-previous": "Previous workspace",
        "settings.gamepad.actions.workspace-next": "Next workspace",
        "settings.gamepad.actions.previous-top-tab": "Previous top tab",
        "settings.gamepad.actions.new-agent": "New agent",
        "settings.gamepad.actions.bottom-tab-input": "Back to Input tab",
        "settings.gamepad.actions.toggle-terminal-pass-through": "Toggle terminal pass-through",
      };
      if (key === "settings.gamepad.resetAction" && values?.action) {
        return `Reset ${String(values.action)} to default`;
      }
      return map[key] ?? key;
    },
    i18n: { language: "en", resolvedLanguage: "en" },
  }),
}));

import { Text } from "react-native";
import { PageLayout } from "@/components/page-layout";
import SettingsScreen from "@/screens/settings-screen";

const GAMEPAD_VIEW = { kind: "section", section: "gamepad" } as const;
const GENERAL_VIEW = { kind: "section", section: "general" } as const;

function renderGamepadPage() {
  return render(<SettingsScreen view={GAMEPAD_VIEW} />);
}

describe("GamepadPage (P2-42b)", () => {
  beforeEach(() => {
    vi.stubGlobal("React", React);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    __setThorDualActiveForTest(true);
    focusTracker.reset();
    captureTracker.calls = [];
    scrollTracker.hasRef = false;
    scrollTracker.hasScrollProps = false;
    scrollTracker.getNativeScrollRef = null;
    scrollTracker.scrollProps = null;
    scrollTracker.scrollTo.mockClear();
    usePadBindingStore.getState().resetAll();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    thorFocus.reset();
    focusTracker.reset();
    usePadBindingStore.getState().resetAll();
    __setThorDualActiveForTest(null);
  });

  it("calls setSwapAB when toggling the A/B swap switch or activating it via lower-screen focus", () => {
    const originalSetSwapAB = usePadBindingStore.getState().setSwapAB;
    const setSwapABSpy = vi.fn(originalSetSwapAB);
    usePadBindingStore.setState({ setSwapAB: setSwapABSpy });

    try {
      renderGamepadPage();

      const swapSwitch = screen.getByRole("switch", { name: "Swap A/B" });
      expect(swapSwitch.getAttribute("aria-checked")).toBe("false");

      fireEvent.click(swapSwitch);
      expect(setSwapABSpy).toHaveBeenCalledWith(true);
      expect(usePadBindingStore.getState().bindings.swapAB).toBe(true);
      expect(swapSwitch.getAttribute("aria-checked")).toBe("true");

      // Lower-screen D-pad lands on the switch row first, and A activates the same toggle.
      act(() => {
        thorFocus.move("down");
      });
      expect(thorFocus.getSnapshot().focusedId).toBe("gamepad-focus-swap-ab");

      act(() => {
        thorFocus.activate();
      });
      expect(setSwapABSpy).toHaveBeenLastCalledWith(false);
      expect(usePadBindingStore.getState().bindings.swapAB).toBe(false);
      expect(swapSwitch.getAttribute("aria-checked")).toBe("false");
    } finally {
      usePadBindingStore.setState({ setSwapAB: originalSetSwapAB });
    }
  });

  it("renders all PAD_ACTION_IDS rows with physical keys and '—' when unbound", () => {
    usePadBindingStore.getState().assignAction("focus-input", null);
    usePadBindingStore.getState().assignAction("focus-input", "x");
    renderGamepadPage();

    const rows = PAD_ACTION_IDS.map((action) => screen.getByTestId(`gamepad-row-${action}`));
    expect(rows).toHaveLength(PAD_ACTION_IDS.length);
    expect(screen.getByTestId("gamepad-action-key-send-to-top").textContent).toBe("—");
    expect(screen.getByTestId("gamepad-action-key-focus-input").textContent).toBe("X");
    expect(screen.getByTestId("gamepad-action-key-push-to-talk").textContent).toBe("Y");
    expect(screen.getByTestId("gamepad-action-key-toggle-terminal-pass-through").textContent).toBe(
      "L3",
    );
  });

  it("captures a new binding on A activation, writes it, and stops capture", () => {
    renderGamepadPage();

    // Activate via lower-screen focus A on push-to-talk row.
    act(() => {
      thorFocus.setRect("gamepad-focus-swap-ab", { x: 0, y: 0, width: 300, height: 48 });
      thorFocus.setRect("gamepad-focus-action-send-to-top", {
        x: 0,
        y: 56,
        width: 300,
        height: 48,
      });
      thorFocus.setRect("gamepad-focus-action-focus-input", {
        x: 0,
        y: 112,
        width: 300,
        height: 48,
      });
      thorFocus.setRect("gamepad-focus-action-push-to-talk", {
        x: 0,
        y: 168,
        width: 300,
        height: 48,
      });
      thorFocus.move("down");
      thorFocus.move("down");
      thorFocus.move("down");
      thorFocus.move("down");
    });
    expect(thorFocus.getSnapshot().focusedId).toBe("gamepad-focus-action-push-to-talk");

    act(() => {
      thorFocus.activate();
    });
    expect(captureTracker.calls).toHaveLength(1);
    expect(screen.getByTestId("gamepad-action-key-push-to-talk").textContent).toBe("Press key...");

    act(() => {
      captureTracker.calls[0].onKey("r1");
    });
    expect(usePadBindingStore.getState().bindings.actions["push-to-talk"]).toBe("r1");
    expect(screen.getByTestId("gamepad-action-key-push-to-talk").textContent).toBe("R1");
    expect(captureTracker.calls[0].stop).toHaveBeenCalledTimes(1);
  });

  it("shakes the row without writing or opening a modal when a binding is rejected", () => {
    vi.useFakeTimers();
    renderGamepadPage();

    fireEvent.click(screen.getByTestId("gamepad-action-toggle-terminal-pass-through"));
    expect(captureTracker.calls).toHaveLength(1);

    const row = screen.getByTestId("gamepad-row-toggle-terminal-pass-through");
    expect(row.getAttribute("data-shaking")).toBe("false");

    act(() => {
      captureTracker.calls[0].onKey("x");
    });

    expect(usePadBindingStore.getState().bindings.actions["toggle-terminal-pass-through"]).toBe(
      "l3",
    );
    expect(row.getAttribute("data-shaking")).toBe("true");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("alertdialog")).toBeNull();

    // Still capturing so the user can press a valid key right after rejection.
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(row.getAttribute("data-shaking")).toBe("false");

    act(() => {
      captureTracker.calls[0].onKey("start");
    });
    expect(usePadBindingStore.getState().bindings.actions["toggle-terminal-pass-through"]).toBe(
      "start",
    );
    expect(captureTracker.calls[0].stop).toHaveBeenCalledTimes(1);
  });

  it("cancels capture on B and on 5-second timeout and stops on unmount", () => {
    vi.useFakeTimers();
    const { unmount } = renderGamepadPage();

    // B cancel
    fireEvent.click(screen.getByTestId("gamepad-action-send-to-top"));
    expect(captureTracker.calls).toHaveLength(1);
    act(() => {
      captureTracker.calls[0].onCancel();
    });
    expect(captureTracker.calls[0].stop).toHaveBeenCalledTimes(1);
    expect(usePadBindingStore.getState().bindings.actions["send-to-top"]).toBe("x");
    expect(screen.getByTestId("gamepad-action-key-send-to-top").textContent).toBe("X");

    // 5s timeout cancel
    fireEvent.click(screen.getByTestId("gamepad-action-send-to-top"));
    expect(captureTracker.calls).toHaveLength(2);
    act(() => {
      vi.advanceTimersByTime(4999);
    });
    expect(captureTracker.calls[1].stop).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(captureTracker.calls[1].stop).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("gamepad-action-key-send-to-top").textContent).toBe("X");

    // Unmount while capturing calls stop()
    fireEvent.click(screen.getByTestId("gamepad-action-focus-input"));
    expect(captureTracker.calls).toHaveLength(3);
    unmount();
    expect(captureTracker.calls[2].stop).toHaveBeenCalledTimes(1);
  });

  it("resets an individual action row to default without resetting other changes", () => {
    usePadBindingStore.getState().setSwapAB(true);
    usePadBindingStore.getState().assignAction("push-to-talk", "r1");
    usePadBindingStore.getState().assignAction("new-agent", "l1");
    renderGamepadPage();

    const resetUnmodified = screen.getByTestId("gamepad-reset-send-to-top");
    expect(resetUnmodified.getAttribute("aria-disabled")).toBe("true");

    const resetPushToTalk = screen.getByTestId("gamepad-reset-push-to-talk");
    expect(resetPushToTalk.getAttribute("aria-disabled")).not.toBe("true");

    fireEvent.click(resetPushToTalk);
    expect(captureTracker.calls).toHaveLength(0);
    expect(usePadBindingStore.getState().bindings.actions["push-to-talk"]).toBe("y");
    expect(screen.getByTestId("gamepad-action-key-push-to-talk").textContent).toBe("Y");
    expect(usePadBindingStore.getState().bindings.actions["new-agent"]).toBe("l1");
    expect(usePadBindingStore.getState().bindings.swapAB).toBe(true);

    // Lower-screen focus can also reach and activate a modified row's reset button.
    act(() => {
      thorFocus.setRect("gamepad-focus-swap-ab", { x: 0, y: 0, width: 300, height: 48 });
      thorFocus.setRect("gamepad-focus-reset-new-agent", { x: 260, y: 400, width: 32, height: 32 });
      thorFocus.move("down");
      thorFocus.move("down");
    });
    expect(thorFocus.getSnapshot().focusedId).toBe("gamepad-focus-reset-new-agent");
    act(() => {
      thorFocus.activate();
    });
    expect(usePadBindingStore.getState().bindings.actions["new-agent"]).toBe("start");
  });

  it("resets all bindings and swapAB via the bottom reset-all button and stops active capture", () => {
    renderGamepadPage();

    const resetAllButton = screen.getByTestId("gamepad-reset-all");
    expect(resetAllButton.getAttribute("aria-disabled")).toBe("true");

    act(() => {
      usePadBindingStore.getState().setSwapAB(true);
      usePadBindingStore.getState().assignAction("push-to-talk", "r1");
    });
    expect(resetAllButton.getAttribute("aria-disabled")).not.toBe("true");

    fireEvent.click(screen.getByTestId("gamepad-action-send-to-top"));
    expect(captureTracker.calls).toHaveLength(1);

    fireEvent.click(resetAllButton);
    expect(captureTracker.calls[0].stop).toHaveBeenCalledTimes(1);
    expect(usePadBindingStore.getState().bindings.swapAB).toBe(false);
    expect(usePadBindingStore.getState().bindings.actions["push-to-talk"]).toBe("y");
    expect(screen.getByTestId("gamepad-action-key-push-to-talk").textContent).toBe("Y");
    expect(resetAllButton.getAttribute("aria-disabled")).toBe("true");
  });

  it("wires focus scope, ring layer, full D-pad traversal, and scroll reveal through real SettingsScreen", () => {
    usePadBindingStore.getState().assignAction("send-to-top", "l1");
    renderGamepadPage();

    // Real SettingsScreen → GamepadPage mounts its own focus ring layer without test wrappers.
    expect(screen.getByTestId("thor-focus-ring-layer")).toBeTruthy();
    expect(screen.queryByTestId("page-layout-scroll-content")).toBeNull();
    expect(scrollTracker.hasRef).toBe(true);
    expect(scrollTracker.hasScrollProps).toBe(true);

    const nativeScroll = scrollTracker.getNativeScrollRef?.();
    expect(nativeScroll).toBeTruthy();
    nativeScroll!.measureInWindow = (cb) => cb(0, 80, 320, 300);

    act(() => {
      scrollTracker.scrollProps?.onLayout?.({
        nativeEvent: { layout: { width: 320, height: 300 } },
      });
      scrollTracker.scrollProps?.onContentSizeChange?.(320, 700);
      thorFocus.setRect("gamepad-focus-swap-ab", { x: 0, y: 100, width: 260, height: 48 });
      thorFocus.setRect("gamepad-focus-action-send-to-top", {
        x: 0,
        y: 160,
        width: 240,
        height: 48,
      });
      thorFocus.setRect("gamepad-focus-reset-send-to-top", {
        x: 256,
        y: 168,
        width: 32,
        height: 32,
      });
      thorFocus.setRect("gamepad-focus-reset-all", { x: 0, y: 520, width: 180, height: 40 });
    });

    // D-pad moves Swap A/B -> Action Row -> Per-row Reset -> Bottom Reset All, scrolling off-screen stops into view.
    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe("gamepad-focus-swap-ab");
    expect(thorFocus.getSnapshot().visible).toBe(true);
    expect(screen.getByTestId("thor-focus-ring")).toBeTruthy();
    expect(scrollTracker.scrollTo).not.toHaveBeenCalled();

    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe("gamepad-focus-action-send-to-top");

    act(() => thorFocus.move("right"));
    expect(thorFocus.getSnapshot().focusedId).toBe("gamepad-focus-reset-send-to-top");

    act(() => thorFocus.move("left"));
    expect(thorFocus.getSnapshot().focusedId).toBe("gamepad-focus-action-send-to-top");

    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe("gamepad-focus-reset-all");
    // 560 bottom exceeds 80 + 300 - 16 = 364 => scrollTo({ y: 196, animated: false })
    expect(scrollTracker.scrollTo).toHaveBeenCalledWith({ y: 196, animated: false });

    // Moving back to action row and activating A starts capture cleanly.
    act(() => thorFocus.move("up"));
    expect(thorFocus.getSnapshot().focusedId).toBe("gamepad-focus-action-send-to-top");
    act(() => thorFocus.activate());
    expect(captureTracker.calls).toHaveLength(1);
    expect(screen.getByTestId("gamepad-action-key-send-to-top").textContent).toBe("Press key...");
  });

  it("does not mount Thor focus scope or scroll region outside dual mode or on other sections", () => {
    render(<SettingsScreen view={GENERAL_VIEW} />);
    expect(screen.queryByTestId("thor-focus-ring-layer")).toBeNull();
    expect(scrollTracker.hasRef).toBe(false);
    expect(scrollTracker.hasScrollProps).toBe(false);
    expect(screen.queryByTestId("page-layout-scroll-content")).toBeNull();
    expect(scrollTracker.scrollProps?.onLayout).toBeUndefined();
    expect(thorFocus.hasTrap()).toBe(false);
    cleanup();

    __setThorDualActiveForTest(false);
    render(<SettingsScreen view={GAMEPAD_VIEW} />);
    expect(screen.queryByTestId("gamepad-settings")).toBeNull();
    expect(screen.queryByTestId("thor-focus-ring-layer")).toBeNull();
    expect(scrollTracker.hasRef).toBe(false);
    expect(scrollTracker.hasScrollProps).toBe(false);
    expect(screen.queryByTestId("page-layout-scroll-content")).toBeNull();
    expect(scrollTracker.scrollProps?.onLayout).toBeUndefined();
    expect(thorFocus.hasTrap()).toBe(false);
  });

  it("leaves PageLayout without ref, scrollProps, or page-layout-scroll-content in non-dual mode", () => {
    __setThorDualActiveForTest(false);
    render(
      <PageLayout title="General">
        <Text>Body</Text>
      </PageLayout>,
    );

    expect(scrollTracker.hasRef).toBe(false);
    expect(scrollTracker.hasScrollProps).toBe(false);
    expect(scrollTracker.scrollProps?.onLayout).toBeUndefined();
    expect(scrollTracker.scrollProps?.onScroll).toBeUndefined();
    expect(scrollTracker.scrollProps?.onContentSizeChange).toBeUndefined();
    expect(screen.queryByTestId("page-layout-scroll-content")).toBeNull();
  });

  it("stops capture when the page loses focus without unmounting so subsequent R1 does not rebind", () => {
    const router = createPadKeyRouter({
      readBindings: () => usePadBindingStore.getState().bindings,
      readHydrated: () => true,
      readContext: () => ({
        keyboardVisible: false,
        approvalVisible: false,
        overlayVisible: false,
        conversationOpen: false,
        moreSubpageOpen: false,
        terminal: null,
        terminalPassThrough: false,
        bottomTab: "input",
        focusVisible: false,
        focusOpenOnTop: false,
        readReminderCount: () => 0,
        focusTrapActive: false,
        browserCanGoBack: false,
      }),
      speech: {
        start: vi.fn(() => true),
        confirm: vi.fn(),
        cancel: vi.fn(),
        stop: vi.fn(),
      },
      openFocusedRowMenu: () => false,
      onIntent: vi.fn(),
    });

    try {
      renderGamepadPage();

      fireEvent.click(screen.getByTestId("gamepad-action-push-to-talk"));
      expect(captureTracker.calls).toHaveLength(1);
      expect(screen.getByTestId("gamepad-action-key-push-to-talk").textContent).toBe(
        "Press key...",
      );

      act(() => {
        focusTracker.setFocused(false);
      });

      // Page stays mounted, yet capture has been stopped immediately on blur.
      expect(screen.getByTestId("gamepad-settings")).toBeTruthy();
      expect(captureTracker.calls[0].stop).toHaveBeenCalledTimes(1);

      act(() => {
        router.handle({
          keyCode: 0,
          keyName: "BUTTON_R1",
          action: "down",
          repeatCount: 0,
          window: "bottom",
          deviceName: "pad",
          synthetic: false,
        });
        router.handle({
          keyCode: 0,
          keyName: "BUTTON_R1",
          action: "up",
          repeatCount: 0,
          window: "bottom",
          deviceName: "pad",
          synthetic: false,
        });
      });

      expect(usePadBindingStore.getState().bindings.actions["push-to-talk"]).toBe("y");
      expect(screen.getByTestId("gamepad-action-key-push-to-talk").textContent).toBe("Y");
    } finally {
      router.dispose();
    }
  });
});
