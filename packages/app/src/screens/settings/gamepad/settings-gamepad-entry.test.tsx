/**
 * @vitest-environment jsdom
 */
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __setThorDualActiveForTest } from "@/dual-top-clean";

const layoutState = vi.hoisted(() => ({ compact: true }));

const routerMock = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  back: vi.fn(),
  canGoBack: vi.fn(() => false),
  navigate: vi.fn(),
  setParams: vi.fn(),
}));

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

vi.mock("expo-router/react-navigation", () => ({
  useFocusEffect: () => {},
  useIsFocused: () => true,
}));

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
  useIsCompactFormFactor: () => layoutState.compact,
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
    t: (key: string) => (key === "settings.sections.gamepad" ? "Gamepad" : key),
    i18n: { language: "en", resolvedLanguage: "en" },
  }),
}));

import SettingsScreen from "@/screens/settings-screen";

const ROOT_VIEW = { kind: "root" } as const;
const GAMEPAD_VIEW = { kind: "section", section: "gamepad" } as const;

describe("SettingsScreen gamepad entry (P2-42b)", () => {
  beforeEach(() => {
    layoutState.compact = true;
    vi.stubGlobal("React", React);
    routerMock.push.mockClear();
    routerMock.replace.mockClear();
  });

  afterEach(() => {
    cleanup();
    __setThorDualActiveForTest(null);
  });

  it("hides the gamepad section entry and content outside dual-screen mode", () => {
    __setThorDualActiveForTest(false);

    render(<SettingsScreen view={ROOT_VIEW} />);
    expect(screen.queryByText("Gamepad")).toBeNull();
    cleanup();

    render(<SettingsScreen view={GAMEPAD_VIEW} />);
    expect(screen.queryByTestId("gamepad-settings")).toBeNull();
  });

  it("shows the gamepad entry only in dual-screen mode and navigates to the gamepad page", () => {
    __setThorDualActiveForTest(true);

    render(<SettingsScreen view={ROOT_VIEW} />);
    const entry = screen.getByText("Gamepad");
    expect(entry).toBeTruthy();

    fireEvent.click(entry);
    expect(routerMock.push).toHaveBeenCalledWith("/settings/gamepad");
    cleanup();

    render(<SettingsScreen view={GAMEPAD_VIEW} />);
    expect(screen.getByTestId("gamepad-settings")).toBeTruthy();
  });
});

// THOR(settings-sidebar): preserve content space on the dual-screen desktop layout.
describe("SettingsScreen desktop sidebar width", () => {
  afterEach(() => {
    cleanup();
    __setThorDualActiveForTest(null);
    layoutState.compact = true;
  });

  it.each([
    [true, 200],
    [false, 320],
  ])("uses the correct width when dual mode is %s", (dual, width) => {
    layoutState.compact = false;
    __setThorDualActiveForTest(dual);
    render(<SettingsScreen view={ROOT_VIEW} />);
    expect(getComputedStyle(screen.getByTestId("settings-sidebar")).width).toBe(`${width}px`);
  });
});
