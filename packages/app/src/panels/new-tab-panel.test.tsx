/** @vitest-environment jsdom */
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { __setThorDualActiveForTest } from "@/dual-top-clean";
import { newTabPanelRegistration } from "./new-tab-panel";

const captures = vi.hoisted(() => ({
  sink: null as null | { scrollBy: (delta: number) => void },
  scrollTo: vi.fn(),
  scrollProps: {} as {
    onLayout?: (event: unknown) => void;
    onContentSizeChange?: (width: number, height: number) => void;
  },
}));
vi.mock("react-native", async () => {
  const ReactModule = await import("react");
  const View = ({
    children,
    testID,
    style,
  }: {
    children?: React.ReactNode;
    testID?: string;
    style?: unknown;
  }) => (
    <div data-testid={testID} data-style={JSON.stringify(style)}>
      {children}
    </div>
  );
  return {
    View,
    Text: View,
    StyleSheet: {
      create: (styles: unknown) => styles,
      compose: (a: unknown, b: unknown) => [a, b],
    },
    Pressable: ({
      children,
      testID,
      style,
    }: {
      children?: React.ReactNode;
      testID?: string;
      style?: unknown;
    }) => (
      <div
        data-testid={testID}
        data-style={JSON.stringify(typeof style === "function" ? style({ pressed: false }) : style)}
      >
        {children}
      </div>
    ),
    ScrollView: ReactModule.forwardRef(
      (
        {
          children,
          contentContainerStyle,
          ...props
        }: {
          children?: React.ReactNode;
          contentContainerStyle?: unknown;
          onLayout?: (event: unknown) => void;
          onScroll?: (event: unknown) => void;
          onContentSizeChange?: (width: number, height: number) => void;
        },
        ref,
      ) => {
        ReactModule.useImperativeHandle(ref, () => ({
          scrollTo: captures.scrollTo,
          getNativeScrollRef: () => ({
            measureInWindow: (cb: (x: number, y: number, width: number, height: number) => void) =>
              cb(0, 0, 400, 400),
          }),
        }));
        captures.scrollProps = props;
        return (
          <div
            data-testid="scroll"
            data-style={JSON.stringify(contentContainerStyle)}
            data-connected={String(
              Boolean(props.onScroll && props.onLayout && props.onContentSizeChange),
            )}
          >
            {children}
          </div>
        );
      },
    ),
    Platform: { OS: "android", select: (v: { android: unknown }) => v.android },
  };
});
vi.mock("react-native-unistyles", () => ({
  StyleSheet: {
    create: (fn: (theme: unknown) => unknown) =>
      fn({
        spacing: { 1: 4, 2: 8, 3: 12, 6: 24, 12: 48 },
        colors: {},
        borderRadius: {},
        borderWidth: { 1: 1 },
        fontSize: { sm: 12 },
        opacity: {},
      }),
  },
  withUnistyles: (component: unknown) => component,
}));
vi.mock("@/stores/panel-store", () => ({ usePanelStore: () => null }));
vi.mock("@/dual-overlays", () => ({
  useUpperScrollSink: (sink: { scrollBy: (delta: number) => void }, active: boolean) => {
    captures.sink = active ? sink : null;
  },
}));
vi.mock("@/constants/platform", () => ({ isWeb: false }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("@/panels/pane-context", () => ({
  usePaneContext: () => ({ host: "main", serverId: "host", tabId: "tab" }),
  usePaneFocus: () => ({ isInteractive: true, focusPane: () => {} }),
}));
vi.mock("@/panels/panel-registry", () => ({ definePanel: (_: string, value: unknown) => value }));
vi.mock("@/workspace-tabs/launcher", () => ({
  useWorkspaceTabLaunchCatalog: () => [
    { id: "tabs", items: ["agent", "terminal"].map((id) => ({ id, label: id, launch: () => {} })) },
    {
      id: "plugin-panels",
      items: ["ssh", "transfer"].map((id) => ({ id, label: id, launch: () => {} })),
    },
    {
      id: "terminal-profiles",
      label: "Terminal profiles",
      items: ["Claude Code", "Codex"].map((id) => ({ id, label: id, launch: () => {} })),
    },
  ],
}));
vi.mock("@/components/terminal-profile-icon", () => ({ TerminalProfileIcon: () => null }));
vi.mock("@/components/ui/shortcut", () => ({ Shortcut: () => null }));
vi.mock("@/hooks/use-shortcut-keys", () => ({ useShortcutKeys: () => null }));
vi.mock("@/hooks/use-keyboard-action-handler", () => ({ useKeyboardActionHandler: () => {} }));

afterEach(() => {
  cleanup();
  __setThorDualActiveForTest(null);
  captures.sink = null;
  captures.scrollTo.mockClear();
});
const Panel = newTabPanelRegistration.component;
describe("new tab panel", () => {
  it("fits the dual-screen list and connects the active scroller to the stick", () => {
    __setThorDualActiveForTest(true);
    render(<Panel />);
    expect(screen.getByTestId("scroll").dataset.style).toContain('"padding":8');
    expect(screen.getByTestId("workspace-new-tab-agent").dataset.style).toContain('"minHeight":44');
    expect(screen.getByTestId("scroll").dataset.connected).toBe("true");
    expect((screen.getByTestId("scroll").firstElementChild as HTMLElement).dataset.style).toContain(
      '"gap":12',
    );
    for (const id of ["agent", "terminal", "ssh", "transfer", "Claude Code", "Codex"]) {
      expect(screen.getByTestId(`workspace-new-tab-${id}`)).toBeTruthy();
    }
    captures.scrollProps.onLayout?.({});
    captures.scrollProps.onContentSizeChange?.(380, 600);
    captures.sink?.scrollBy(250);
    expect(captures.scrollTo).toHaveBeenCalledWith({ y: 200, animated: false });
    captures.sink?.scrollBy(-12);
    expect(captures.scrollTo).toHaveBeenLastCalledWith({ y: 188, animated: false });
  });
  it("preserves the single-screen layout", () => {
    __setThorDualActiveForTest(false);
    render(<Panel />);
    expect(screen.getByTestId("scroll").dataset.style).not.toContain('"padding":8');
    expect(screen.getByTestId("scroll").dataset.connected).toBe("false");
    expect((screen.getByTestId("scroll").firstElementChild as HTMLElement).dataset.style).toContain(
      '"gap":48',
    );
    expect(captures.sink).toBeNull();
  });
});
