import type { ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { PortalProvider } from "@gorhom/portal";
import { LucideProvider } from "lucide-react-native";
import { queryClient } from "@/data/query-client";
import { I18nProvider } from "@/i18n/provider";
import { ToastProvider } from "@/contexts/toast-context";
import {
  BOTTOM_SURFACE_PORTAL_HOST,
  FloatingPanelPortalHost,
  FloatingPanelPortalHostNameProvider,
} from "@/components/ui/floating-panel-portal";
import { ICON_STROKE_WIDTH } from "@/styles/theme";
import { KeyboardActionDispatcherProvider } from "@/keyboard/keyboard-action-dispatcher-context";
import { CommandCenterProvider } from "@/command-center/provider";
import { ComposerEditingSessionsProvider } from "@/composer/editing-session";
import { SheetHostScope } from "@/components/ui/isolated-bottom-sheet-modal";
import { SheetContentBridgeProvider } from "@/components/ui/sheet-content-bridge";
import { AddHostProvider } from "@/hosts/add-host";
import { ApprovalPreemptionProvider } from "./overlays/approval-preemption";
import { BottomConfirmDialogHost } from "./overlays/bottom-confirm-dialog-host";
import { BottomVoiceOverlay } from "./speech/bottom-voice-overlay";
import { sharedRootInstances } from "./shared/instances";
import { thorMenuSheetContentBridge } from "./console/menu-sheet-focus";

/**
 * Portal host name owned by the bottom screen. The top root registers the default
 * `content-floating-panels` name, and `portalHostElements` is a module-level Map shared by both
 * surfaces, so this name must never be the default one (`thor-results/P2-01/MATRIX.md`, O1).
 *
 * THOR(ux-v2 R1-05): the value lives in `floating-panel-portal` because upstream code has to be able
 * to tell "this tree is the lower surface" without importing `@/dual-screen`. R2-02 splits that job:
 * the name addresses this surface's host, `FloatingPanelLowerSurfaceProvider` says which surface the
 * tree belongs to (the name alone cannot, because a surface can rename its host).
 */
export const BOTTOM_PORTAL_HOST = BOTTOM_SURFACE_PORTAL_HOST;

/**
 * The provider tree the bottom root needs, in the order `docs/thor/design/P2-reuse-map.md` §3.1
 * lays out: data first, then shared root instances, then this screen's own visuals.
 *
 * Deliberately absent: ExpoRoot, HostRuntimeBootstrapProvider, HostSessionManager, SessionProvider,
 * a second layout-mode publisher, and `KeyboardProvider`. The last one measures the activity window,
 * not this one, and installs a second inset listener on the same activity root; this screen's
 * keyboard height comes from `useBottomImeInset()` instead (card §D, Terra review 4).
 */
export function BottomScreenProviders({ children }: { children: ReactNode }) {
  return (
    <DataProviders>
      <KeyboardActionDispatcherProvider dispatcher={sharedRootInstances.dispatcher}>
        <CommandCenterProvider registry={sharedRootInstances.registry}>
          <ComposerEditingSessionsProvider sessions={sharedRootInstances.sessions}>
            {/* THOR(cross-root-shared): “更多 → 历史”页就是上游的 SessionsScreenContent，它经
                `useImportSession → useHostChooser → useAddHost` 直接读 AddHost 上下文。上屏把 provider
                挂在 ExpoRoot 之上、Presentation 继承不到，所以这里交出同一个流程实例；添主机的
                弹层仍由上屏的 AddHostFlowHost 画，下屏不另画一份。 */}
            <AddHostProvider flow={sharedRootInstances.addHost}>
              <OverlayProviders>{children}</OverlayProviders>
            </AddHostProvider>
          </ComposerEditingSessionsProvider>
        </CommandCenterProvider>
      </KeyboardActionDispatcherProvider>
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

function OverlayProviders({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <PortalProvider>
        {/* THOR(per-window-sheet-stack): 双屏模式下每个 RN root 一个 gorhom modal 栈。
            Gorhom 把 modal 渲染进 provider 所在的 React 树，跨 root 共用一个栈在物理上做不到
            （sheet 只能画在上屏窗口里）；栈内"sheet 叠 sheet"的语义在每个窗口内部仍然成立。
            裁决与约束见 PLAN.md 的 11-08 (P2-01 O2) 一条：只在双屏模式下生效，只多挂这一层
            provider，所有 sheet 仍走 IsolatedBottomSheetModal / SheetHostScope，不跨窗口 present，
            单屏行为与上游一致。 */}
        <BottomSheetModalProvider>
          <FloatingPanelPortalHostNameProvider hostName={BOTTOM_PORTAL_HOST} lowerSurface>
            {/* THOR(per-window-sheet-stack): sheets opened here draw in this window's host and
                stack, never the upper screen's. The host spans the whole lower surface so a sheet
                sizes to this window; content reads the providers above this scope. */}
            <SheetHostScope>
              {/* THOR(ux-11): menu sheets opened on this screen join its gamepad cursor: the
                  content is rendered on the far side of gorhom's portal, so the trap and the row
                  slot are handed over here rather than provided around the page. */}
              <SheetContentBridgeProvider bridge={thorMenuSheetContentBridge}>
                <ApprovalLayer>{children}</ApprovalLayer>
              </SheetContentBridgeProvider>
            </SheetHostScope>
          </FloatingPanelPortalHostNameProvider>
        </BottomSheetModalProvider>
      </PortalProvider>
    </ToastProvider>
  );
}

/** The approval takeover and the lower screen's confirmation sheet, above the page they cover. */
function ApprovalLayer({ children }: { children: ReactNode }) {
  return (
    <ApprovalPreemptionProvider>
      <BottomPortalHost>{children}</BottomPortalHost>
      <BottomVoiceOverlay />
      <BottomConfirmDialogHost />
    </ApprovalPreemptionProvider>
  );
}

/** The host sits beside the screen content, inside the bottom window's own portal tree. */
function BottomPortalHost({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <FloatingPanelPortalHost name={BOTTOM_PORTAL_HOST} />
    </>
  );
}
