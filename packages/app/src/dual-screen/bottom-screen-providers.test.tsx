import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@gorhom/portal", () => ({
  Portal: () => null,
  PortalProvider: ({ children }: { children: React.ReactNode }) => children,
  PortalHost: () => null,
}));

vi.mock("lucide-react-native", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    LucideProvider: ({ children }: { children: React.ReactNode }) => children,
  };
});

// The shared bottom-sheet double refuses to answer `useBottomSheetModal`; the approval-preemption
// provider in this tree only needs `dismissAll`.
vi.mock("@gorhom/bottom-sheet", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useBottomSheetModal: () => ({ dismissAll: () => {} }),
}));

import { useKeyboardActionDispatcher } from "@/keyboard/keyboard-action-dispatcher-context";
import { useCommandCenterContributions } from "@/command-center/provider";
import {
  ComposerEditingScope,
  WorkspaceComposerEditingSessionsProvider,
  useComposerEditingSession,
} from "@/composer/editing-session";
import { useSheetContentBridge } from "@/components/ui/sheet-content-bridge";
import { BottomScreenProviders } from "./bottom-screen-providers";
import { thorMenuSheetContentBridge } from "./console/menu-sheet-focus";
import { sharedRootInstances } from "./shared/instances";

describe("BottomScreenProviders", () => {
  it("injects sharedRootInstances for dispatcher, registry, and sessions", () => {
    let capturedDispatcher: unknown = null;
    let capturedContributions: unknown = null;
    let capturedSession: unknown = null;

    function TestChild() {
      capturedDispatcher = useKeyboardActionDispatcher();
      capturedContributions = useCommandCenterContributions();
      return (
        <WorkspaceComposerEditingSessionsProvider workspaceKey="host:workspace">
          <ComposerEditingScope tabId="tab-1" targetKey="agent:a">
            <TestSessionChild />
          </ComposerEditingScope>
        </WorkspaceComposerEditingSessionsProvider>
      );
    }

    function TestSessionChild() {
      capturedSession = useComposerEditingSession("chat");
      return null;
    }

    renderToStaticMarkup(
      <BottomScreenProviders>
        <TestChild />
      </BottomScreenProviders>,
    );

    expect(capturedDispatcher).toBe(sharedRootInstances.dispatcher);
    expect(capturedContributions).toEqual({ contributions: [] });
    expect(capturedSession).toBe(
      sharedRootInstances.sessions.get("host:workspace", "tab-1", "agent:a", "chat"),
    );
  });

  it("hands this screen's sheets the menu cursor bridge (ux-11 C)", () => {
    // The menu engine renders a sheet's content through `@gorhom/portal`, so the only way the
    // cursor reaches it is a bridge registered above the page.
    let captured: unknown = null;
    function TestChild() {
      captured = useSheetContentBridge();
      return null;
    }

    renderToStaticMarkup(
      <BottomScreenProviders>
        <TestChild />
      </BottomScreenProviders>,
    );

    expect(captured).toBe(thorMenuSheetContentBridge);
  });
});
