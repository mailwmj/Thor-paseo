import type { ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { PortalProvider } from "@gorhom/portal";
import { LucideProvider } from "lucide-react-native";
import { queryClient } from "@/data/query-client";
import { I18nProvider } from "@/i18n/provider";
import { ToastProvider } from "@/contexts/toast-context";
import { KeyboardShiftProvider } from "@/keyboard/shift";
import {
  FloatingPanelPortalHost,
  FloatingPanelPortalHostNameProvider,
} from "@/components/ui/floating-panel-portal";
import { ICON_STROKE_WIDTH } from "@/styles/theme";

/**
 * Portal host name owned by the bottom screen. The top root registers the default
 * `content-floating-panels` name, and `portalHostElements` is a module-level Map shared by both
 * surfaces, so this name must never be the default one.
 */
export const BOTTOM_PORTAL_HOST = "thor-bottom-floating-panels";

/**
 * The provider tree the bottom root needs for real Paseo overlays. Same shape as the top root's
 * chain, minus everything that owns a route, a runtime or a layout mode: this surface has no
 * ExpoRouter and must not publish window layout.
 */
export function OverlayLabProviders({ children }: { children: ReactNode }) {
  return (
    <DataProviders>
      <KeyboardProviders>
        <OverlayProviders>{children}</OverlayProviders>
      </KeyboardProviders>
    </DataProviders>
  );
}

function DataProviders({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <SafeAreaProvider>
          <LucideProvider strokeWidth={ICON_STROKE_WIDTH}>{children}</LucideProvider>
        </SafeAreaProvider>
      </I18nProvider>
    </QueryClientProvider>
  );
}

/** `KeyboardShiftProvider` reads `react-native-keyboard-controller`, so it sits inside it. */
function KeyboardProviders({ children }: { children: ReactNode }) {
  return (
    <KeyboardProvider>
      <KeyboardShiftProvider>{children}</KeyboardShiftProvider>
    </KeyboardProvider>
  );
}

function OverlayProviders({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <PortalProvider>
        <BottomSheetModalProvider>
          <FloatingPanelPortalHostNameProvider hostName={BOTTOM_PORTAL_HOST}>
            {children}
            <FloatingPanelPortalHost name={BOTTOM_PORTAL_HOST} />
          </FloatingPanelPortalHostNameProvider>
        </BottomSheetModalProvider>
      </PortalProvider>
    </ToastProvider>
  );
}
