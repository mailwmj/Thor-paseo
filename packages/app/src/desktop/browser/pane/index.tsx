import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Linking, Text, View } from "react-native";
import { WebView, type WebViewNavigation } from "react-native-webview";
import { useTranslation } from "react-i18next";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import { ArrowLeft, RotateCw } from "lucide-react-native";
import { useRetainedPanelActive } from "@/components/retained-panel";
import { Button } from "@/components/ui/button";
import { PressHighlight } from "@/components/ui/press-highlight";
import { EditingTextInput } from "@/components/ui/text-input";
import { browserTabLabel } from "@/desktop/browser/store/state";
import { useBrowserStore } from "@/desktop/browser/store";
import {
  displayBrowserAddress,
  tracksBrowserNavigation,
  useBrowserAddressEdit,
} from "./address-edit";
import { attachThorBrowserHistory, useUpperScrollSink } from "@/dual-overlays";
// THOR(p2-31) item 5: the address bar is editable on the dual-screen top screen.
import { useIsThorDualActive } from "@/dual-top-clean";
import {
  consumeThorBrowserAddressEdit,
  normalizeThorBrowserAddress,
  useThorBrowserAddressEditRequest,
} from "@/dual-top-pages";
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
 * lower screen's binding need no second browser model.
 *
 * THOR(p2-31) item 5: the address row is editable in dual-screen mode (user decision 11-11 moved
 * "open a URL" from the lower screen to here). Tapping the address opens it for typing — on a tab
 * that is already showing a page as well as on a blank one the lower entries open — and Enter loads
 * the typed address in this tab. With the switch off, or on a single screen, the row is read-only
 * exactly as it was: the ways to change the page are the back and reload buttons.
 */
export function BrowserPane({ browserId }: BrowserPaneProps) {
  const { t } = useTranslation();
  const browser = useBrowserStore((state) => state.browsersById[browserId] ?? null);
  const updateBrowser = useBrowserStore((state) => state.updateBrowser);
  const isActive = useRetainedPanelActive();
  const addressEditable = useIsThorDualActive();
  const webviewRef = useRef<WebView | null>(null);
  // The address the tab was opened with. Navigations update the record, and following the record
  // would reload the page on every step it takes.
  const initialUrlRef = useRef<string | null>(null);
  initialUrlRef.current ??= browser?.url ?? null;
  // The address this pane is showing. It changes only when somebody types a new one: following the
  // record would reload the page on every step the page itself takes.
  const [loadUrl, setLoadUrl] = useState<string>(initialUrlRef.current ?? "");
  const source = useMemo(() => ({ uri: loadUrl }), [loadUrl]);
  const editRequested = useThorBrowserAddressEditRequest(browserId);
  const onRequestTaken = useCallback(() => {
    consumeThorBrowserAddressEdit(browserId);
  }, [browserId]);
  const commitAddress = useCallback(
    (nextUrl: string) => {
      setLoadUrl(nextUrl);
      updateBrowser(browserId, {
        url: nextUrl,
        title: "",
        isLoading: true,
        lastError: null,
        canGoBack: false,
        canGoForward: false,
      });
    },
    [browserId, updateBrowser],
  );
  const address = useBrowserAddressEdit({
    url: browser?.url ?? "",
    editable: addressEditable,
    requested: editRequested,
    onRequestTaken,
    normalize: normalizeThorBrowserAddress,
    onCommit: commitAddress,
  });

  // THOR(right-stick): the stick scrolls the page itself. A WebView is its own scroll container, so
  // the sink is one call into the page rather than a native scroll view (card P2-14b).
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
      // THOR(p2-31) item 5: on the dual-screen top screen the placeholder document a blank tab sits
      // on is not a page and does not rename the tab. A single screen's record follows every
      // navigation, `about:blank` included, exactly as upstream did.
      if (!tracksBrowserNavigation({ url: state.url, addressEditable })) return;
      updateBrowser(browserId, {
        url: state.url,
        // A page without a title still needs a name in the tab strip: the host it came from.
        title: browserTabLabel({ title: state.title, url: state.url }),
        canGoBack: state.canGoBack,
        canGoForward: state.canGoForward,
      });
    },
    [addressEditable, browserId, updateBrowser],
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
  // Upstream's row is the address as text. THOR(p2-31) item 5: in dual-screen mode the same row is a
  // control that opens the editor in its place, so a tab that is already showing a page can be sent
  // somewhere else without opening another one.
  function renderAddressText() {
    const text = (
      <Text style={styles.address} numberOfLines={1} testID="thor-browser-address">
        {addressEditable ? displayBrowserAddress(url) : url}
      </Text>
    );
    if (!addressEditable) return text;
    return (
      <PressHighlight
        accessibilityRole="button"
        accessibilityLabel={t("console.browser.addressPlaceholder")}
        onPress={address.beginEdit}
        testID="thor-browser-address-open"
        style={styles.addressTarget}
      >
        {text}
      </PressHighlight>
    );
  }
  const lastError = address.rejected
    ? t("console.browser.invalidAddress")
    : (browser?.lastError ?? null);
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
        {address.draft === null ? (
          renderAddressText()
        ) : (
          <EditingTextInput
            autoFocus
            initialValue={address.draft}
            onChangeText={address.change}
            onSubmitEditing={address.submit}
            onBlur={address.cancel}
            accessibilityLabel={t("console.browser.addressPlaceholder")}
            placeholder={t("console.browser.addressPlaceholder")}
            placeholderTextColor={styles.addressPlaceholder.color}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            returnKeyType="go"
            style={styles.addressInput}
            testID="thor-browser-address-input"
          />
        )}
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
  // The address as a control: same row, same type, one touch target around it.
  addressTarget: {
    flex: 1,
    minWidth: 0,
    height: 32,
    justifyContent: "center",
    paddingHorizontal: theme.spacing[1],
    borderRadius: theme.borderRadius.md,
  },
  // The editor replaces the row's text in place, so the row does not move while it is typed into.
  addressInput: {
    flex: 1,
    minWidth: 0,
    height: 32,
    paddingVertical: 0,
    paddingHorizontal: theme.spacing[1],
    color: theme.colors.foreground,
    fontSize: theme.fontSize.sm,
  },
  addressPlaceholder: {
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
