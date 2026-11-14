import { useCallback, useEffect, useMemo, useRef } from "react";
import { Linking, Text, View } from "react-native";
import { WebView, type WebViewNavigation } from "react-native-webview";
import { useTranslation } from "react-i18next";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import { ArrowLeft, RotateCw } from "lucide-react-native";
import { useRetainedPanelActive } from "@/components/retained-panel";
import { Button } from "@/components/ui/button";
import { PressHighlight } from "@/components/ui/press-highlight";
import { browserTabLabel } from "@/desktop/browser/store/state";
import { useBrowserStore } from "@/desktop/browser/store";
import { attachThorBrowserHistory, useUpperScrollSink } from "@/dual-overlays";
import { ICON_SIZE, type Theme } from "@/styles/theme";
import { isHttpUrl } from "@/utils/http-url";

interface BrowserPaneProps {
  browserId: string;
  serverId: string;
  workspaceId: string;
  cwd: string | null;
  isInteractive?: boolean;
  onFocusPane?: () => void;
}

/**
 * THOR(browser): the upper screen's browser tab on a phone (P2-15).
 *
 * The desktop pane drives an Electron `<webview>`; this one is a `react-native-webview` that loads
 * the record's address and keeps the same record current, so the tab strip, the tab's label and the
 * lower screen's binding need no second browser model. The address row is read-only by design: the
 * two ways to change the page are the reload and back buttons here and the lower screen's "open URL"
 * page, which opens a new tab.
 */
export function BrowserPane({ browserId }: BrowserPaneProps) {
  const { t } = useTranslation();
  const browser = useBrowserStore((state) => state.browsersById[browserId] ?? null);
  const updateBrowser = useBrowserStore((state) => state.updateBrowser);
  const isActive = useRetainedPanelActive();
  const webviewRef = useRef<WebView | null>(null);
  // The address the tab was opened with. Navigations update the record, and following the record
  // would reload the page on every step it takes.
  const initialUrlRef = useRef<string | null>(null);
  initialUrlRef.current ??= browser?.url ?? null;
  const source = useMemo(() => ({ uri: initialUrlRef.current ?? "" }), []);

  // THOR(right-stick): the upper screen's left stick scrolls the page itself. A WebView is its own
  // scroll container, so the sink is one call into the page rather than a native scroll view
  // (card P2-14b; the upper screen's stick is the left one since P2-33).
  const stickScrollSink = useMemo(
    () => ({
      scrollBy: (deltaDp: number) => {
        if (!Number.isFinite(deltaDp) || deltaDp === 0) return;
        webviewRef.current?.injectJavaScript(`window.scrollBy(0, ${Math.round(deltaDp)}); true;`);
      },
    }),
    [],
  );
  useUpperScrollSink(stickScrollSink, isActive);

  // THOR(browser): B goes back inside the page while this is the upper screen's tab (P2-15).
  const canGoBack = browser?.canGoBack ?? false;
  const goBack = useCallback(() => {
    webviewRef.current?.goBack();
  }, []);
  const historyHandle = useMemo(
    () => ({ canGoBack: () => canGoBack, goBack }),
    [canGoBack, goBack],
  );
  useEffect(() => {
    if (!isActive) return undefined;
    return attachThorBrowserHistory(historyHandle);
  }, [historyHandle, isActive]);

  const reload = useCallback(() => {
    updateBrowser(browserId, { lastError: null, isLoading: true });
    webviewRef.current?.reload();
  }, [browserId, updateBrowser]);

  const handleLoadStart = useCallback(() => {
    updateBrowser(browserId, { isLoading: true, lastError: null });
  }, [browserId, updateBrowser]);

  const handleLoadEnd = useCallback(() => {
    updateBrowser(browserId, { isLoading: false });
  }, [browserId, updateBrowser]);

  const handleNavigationChange = useCallback(
    (state: WebViewNavigation) => {
      updateBrowser(browserId, {
        url: state.url,
        // A page without a title still needs a name in the tab strip: the host it came from.
        title: browserTabLabel({ title: state.title, url: state.url }),
        canGoBack: state.canGoBack,
        canGoForward: state.canGoForward,
      });
    },
    [browserId, updateBrowser],
  );

  const handleError = useCallback(() => {
    updateBrowser(browserId, {
      isLoading: false,
      lastError: t("workspace.browser.errors.failedToLoad"),
    });
  }, [browserId, t, updateBrowser]);

  /**
   * A link inside the page opens in this tab, which is what a browser tab is for. Anything that is
   * not http(s) is a request for another app — `mailto:`, `tel:`, an app's deep link — so the
   * system gets it and this page stays where it is.
   */
  const handleShouldStartLoad = useCallback((request: { url: string }) => {
    if (isHttpUrl(request.url) || request.url === "about:blank") return true;
    void Linking.openURL(request.url).catch((error: unknown) => {
      console.warn("[BrowserPane] the system could not open the link", error);
    });
    return false;
  }, []);

  const url = browser?.url ?? "";
  const lastError = browser?.lastError ?? null;
  const backAccessibilityState = useMemo(() => ({ disabled: !canGoBack }), [canGoBack]);

  return (
    <View style={styles.container} testID="thor-browser-pane">
      <View style={styles.addressRow}>
        <PressHighlight
          accessibilityRole="button"
          accessibilityLabel={t("workspace.browser.controls.back")}
          accessibilityState={backAccessibilityState}
          disabled={!canGoBack}
          onPress={goBack}
          testID="thor-browser-back"
          style={[styles.addressButton, canGoBack ? null : styles.disabledButton]}
        >
          <ThemedArrowLeft size={ICON_SIZE.md} uniProps={addressIconMapping} />
        </PressHighlight>
        <Text style={styles.address} numberOfLines={1} testID="thor-browser-address">
          {url}
        </Text>
        <PressHighlight
          accessibilityRole="button"
          accessibilityLabel={t("workspace.browser.controls.refresh")}
          onPress={reload}
          testID="thor-browser-reload"
          style={styles.addressButton}
        >
          <ThemedRotateCw size={ICON_SIZE.md} uniProps={addressIconMapping} />
        </PressHighlight>
      </View>
      {lastError ? (
        <View style={styles.errorRow} testID="thor-browser-error">
          <Text style={styles.errorText} numberOfLines={2}>
            {lastError}
          </Text>
          <Button variant="secondary" size="sm" onPress={reload} testID="thor-browser-retry">
            {t("common.actions.retry")}
          </Button>
        </View>
      ) : null}
      <WebView
        ref={webviewRef}
        testID="thor-browser-webview"
        style={styles.webview}
        source={source}
        onLoadStart={handleLoadStart}
        onLoadEnd={handleLoadEnd}
        onNavigationStateChange={handleNavigationChange}
        onError={handleError}
        onShouldStartLoadWithRequest={handleShouldStartLoad}
        // A `target=_blank` link has no second window to go to here: it loads in this tab.
        setSupportMultipleWindows={false}
        javaScriptCanOpenWindowsAutomatically={false}
        domStorageEnabled
        thirdPartyCookiesEnabled
        cacheEnabled
      />
    </View>
  );
}

const addressIconMapping = (theme: Theme): { color: string } => ({
  color: theme.colors.foregroundMuted,
});

const ThemedArrowLeft = withUnistyles(ArrowLeft);
const ThemedRotateCw = withUnistyles(RotateCw);

const ADDRESS_ROW_HEIGHT = 36;

const styles = StyleSheet.create((theme) => ({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  addressRow: {
    height: ADDRESS_ROW_HEIGHT,
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[1],
    paddingHorizontal: theme.spacing[1],
    backgroundColor: theme.colors.surface1,
    borderBottomWidth: theme.borderWidth[1],
    borderColor: theme.colors.border,
  },
  addressButton: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: theme.borderRadius.md,
  },
  disabledButton: {
    opacity: theme.opacity[50],
  },
  address: {
    flex: 1,
    minWidth: 0,
    fontSize: theme.fontSize.sm,
    color: theme.colors.foregroundMuted,
  },
  errorRow: {
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[3],
    paddingHorizontal: theme.spacing[3],
    paddingVertical: theme.spacing[2],
    backgroundColor: theme.colors.surface2,
  },
  errorText: {
    flex: 1,
    minWidth: 0,
    fontSize: theme.fontSize.sm,
    color: theme.colors.palette.red[500],
  },
  webview: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
}));
