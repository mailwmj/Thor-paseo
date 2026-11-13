import { RotateCw } from "lucide-react-native";
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Text, View, type StyleProp, type TextStyle } from "react-native";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import {
  extraMutedIconColorMapping,
  iconButtonChromeGlyphSize,
  smallIconButtonChromeFrameSize,
} from "@/components/ui/icon-button-chrome";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { ToolbarButton, paneContentToolbarIconSize } from "@/components/ui/pane-content-toolbar";
import { StatusBadge } from "@/components/ui/status-badge";
import { useIsCompactFormFactor } from "@/constants/layout";
import { isNative } from "@/constants/platform";
import { wrapFocusSlot, type FocusSlot } from "@/components/ui/focus-slot";
export type { FocusSlot } from "@/components/ui/focus-slot";
import type { TFunction } from "i18next";
import { UsageBalanceBar } from "./balance-bar";
import type { UsageDisplay } from "./display";
import { formatAgo, formatProviderUsageLabel } from "./format";
import { resolveUsageReport, type UsageRefresh } from "./model";
import { useReportRefresh } from "./queries";
import { UsageSourceIcon } from "./source-icon";
import type { UsageReport, UsageReportEntry, UsageWindow } from "./types";
import { UsageWindowBar } from "./window-bar";
import { useRelativeTimeTick } from "./use-relative-time-tick";

function statusText(report: UsageReport, t: TFunction): string | null {
  if (report.status === "available") return null;
  return report.status === "error"
    ? t("providerUsage.status.error")
    : t("providerUsage.status.unavailable");
}

const ThemedRotateCw = withUnistyles(RotateCw);
const ThemedLoadingSpinner = withUnistyles(LoadingSpinner);

/** THOR(ux-v2) S-12: the cursor id of one card's refresh button. */
export function usageRefreshFocusId(entryId: string): string {
  return `usage-refresh-focus-${entryId}`;
}

/**
 * THOR(ux-v2) S-09: `console` is the lower screen's card. It drops the padding the settings card
 * supplies there, runs one size up, and prints the freshness under the title instead of the footer.
 */
export type UsageCardVariant = "default" | "console";

export function UsageCard({
  serverId,
  agentId,
  entry,
  display,
  pinnable,
  refreshable,
  compact = false,
  variant = "default",
  focusSlot,
}: {
  serverId: string;
  agentId?: string;
  entry: UsageReportEntry;
  display: UsageDisplay;
  /** Whether each window row pins the window to the sidebar. */
  pinnable: boolean;
  /** Whether the header has a Refresh button. Without one the freshness shows on the card. */
  refreshable: boolean;
  compact?: boolean;
  variant?: UsageCardVariant;
  /** THOR(ux-v2) S-12: wraps the refresh button for the lower screen's cursor. */
  focusSlot?: FocusSlot;
}) {
  const { t } = useTranslation();
  const isCompact = useIsCompactFormFactor();
  const { refresh, refreshState } = useReportRefresh(serverId, entry.id, agentId);
  // Where there is no hover the freshness is printed on the card; elsewhere the Refresh tooltip.
  const showsFreshnessInline = isNative || isCompact || !refreshable;
  const usage = entry.report;
  const status = statusText(usage, t);
  const footer = entry.account.label ?? null;
  const { windows, balances, details, planLabel, successfulAt, retained, messages } =
    resolveUsageReport(entry, t);

  const chrome = useMemo(
    () => resolveCardChrome(variant, showsFreshnessInline),
    [variant, showsFreshnessInline],
  );
  const containerStyle = useMemo(
    () => [
      styles.container,
      compact ? styles.containerCompact : styles.containerPadded,
      // THOR(ux-v2) S-09: the console card wraps its own padding and packs tighter.
      chrome.container,
    ],
    [compact, chrome],
  );
  const headerStyle = useMemo(() => [styles.header, chrome.header], [chrome]);
  const nameStyle = useMemo(() => [styles.name, chrome.name], [chrome]);
  const dotStyle = useMemo(
    () => [
      styles.statusDot,
      usage.status === "available" && styles.statusDotAvailable,
      usage.status === "error" && styles.statusDotError,
    ],
    [usage.status],
  );

  return (
    <View style={containerStyle} testID={`usage-report-${entry.id}`}>
      <View style={headerStyle}>
        <UsageSourceIcon svg={entry.icon ?? null} size={14} />
        <Text style={nameStyle} numberOfLines={1}>
          {entry.sourceLabel}
        </Text>
        {planLabel ? <StatusBadge label={planLabel} variant="muted" size="xs" /> : null}
        <View style={styles.headerSpacer} />
        {status ? (
          <View style={styles.statusRow}>
            <View style={dotStyle} />
            <Text style={styles.statusLabel}>{status}</Text>
          </View>
        ) : null}
        {refreshable
          ? wrapFocusSlot(
              focusSlot,
              { id: usageRefreshFocusId(entry.id), onActivate: refresh },
              <UsageRefreshButton
                sourceLabel={entry.sourceLabel}
                successfulAt={successfulAt}
                retained={retained}
                refreshState={refreshState}
                onRefresh={refresh}
                compact={isCompact}
              />,
            )
          : null}
      </View>

      {chrome.metaLine ? (
        <UsageMetaLine
          successfulAt={successfulAt}
          retained={retained}
          account={footer}
          testID="usage-freshness"
        />
      ) : null}

      {messages.length > 0 ? (
        <Text style={chrome.error} numberOfLines={chrome.errorLines} testID="usage-login-error">
          {messages.join("\n")}
        </Text>
      ) : null}

      {windows.length > 0 || balances.length > 0 ? (
        <View style={styles.bars}>
          {windows.map((window) => (
            <CardWindowBar
              key={window.id}
              entry={entry}
              window={window}
              retained={retained}
              display={display}
              pinnable={pinnable}
            />
          ))}
          {balances.map((balance) => (
            <UsageBalanceBar key={balance.id} balance={balance} retained={retained} />
          ))}
        </View>
      ) : null}

      {details.length > 0 ? (
        <View style={styles.details}>
          {details.map((detail) => (
            <View key={detail.id} style={[styles.detailRow, chrome.detailRow]}>
              <Text style={styles.detailLabel} numberOfLines={1}>
                {/* THOR(ux-v2 T-06): plugin detail rows ship their own English label, e.g. the
                    "Balance"/"Granted" pair the lower usage tab shows; word them like the rest. */}
                {formatProviderUsageLabel(detail.id, detail.label, t)}
              </Text>
              <Text style={styles.detailValue} numberOfLines={1}>
                {detail.value}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {!chrome.metaLine && (footer || showsFreshnessInline) ? (
        <View style={styles.footerRow}>
          <Text style={styles.footer} numberOfLines={1}>
            {footer}
          </Text>
          {chrome.freshnessInFooter ? (
            <UsageFreshness
              successfulAt={successfulAt}
              retained={retained}
              style={styles.freshness}
              testID="usage-freshness"
            />
          ) : null}
        </View>
      ) : null}

      {refreshState === "failed" ? (
        <Text style={chrome.error} numberOfLines={chrome.errorLines} testID="usage-refresh-error">
          {t("providerUsage.refreshFailed")}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * THOR(ux-v2) S-09/R1-15: the two shapes `UsageCard` draws. The console card runs at the upstream
 * size, prints the freshness and the account on one line, and keeps its errors to two readable
 * lines; everything else is the settings card the upper screen and the sidebar already use.
 */
function resolveCardChrome(variant: UsageCardVariant, showsFreshnessInline: boolean) {
  const isConsole = variant === "console";
  return {
    container: isConsole ? styles.containerConsole : null,
    header: isConsole ? styles.headerConsole : null,
    name: isConsole ? styles.nameConsole : null,
    detailRow: isConsole ? styles.detailRowConsole : null,
    error: isConsole ? styles.errorConsole : styles.error,
    errorLines: isConsole ? 2 : undefined,
    // R1-15: one line for "更新于 刚刚 · 账号" instead of two.
    metaLine: isConsole && showsFreshnessInline,
    freshnessInFooter: showsFreshnessInline && !isConsole,
  };
}

function CardWindowBar({
  entry,
  window,
  display,
  pinnable,
  retained,
}: {
  retained: boolean;
  entry: UsageReportEntry;
  window: UsageWindow;
  display: UsageDisplay;
  pinnable: boolean;
}) {
  const { t } = useTranslation();
  const pin = useMemo(
    () => ({ sourceId: entry.sourceId, windowId: window.id }),
    [entry.sourceId, window.id],
  );
  const { togglePin } = display;
  const toggle = useCallback(() => togglePin(pin), [pin, togglePin]);
  return (
    <UsageWindowBar
      window={window}
      retained={retained}
      displayAs={display.displayAs}
      pinnable={pinnable}
      pinned={display.isPinned(pin)}
      onTogglePin={toggle}
      pinLabel={`${t("providerUsage.pin")} ${entry.sourceLabel} ${formatProviderUsageLabel(window.id, window.label, t)}`}
      pinTestID={`usage-pin-${entry.sourceId}-${window.id}`}
    />
  );
}

/** Refreshes this one report. Its tooltip says when the report on screen was fetched. */
function UsageRefreshButton({
  sourceLabel,
  successfulAt,
  retained,
  refreshState,
  onRefresh,
  compact,
}: {
  sourceLabel: string;
  successfulAt: string | null;
  retained: boolean;
  refreshState: UsageRefresh;
  onRefresh: () => void;
  compact: boolean;
}) {
  const { t } = useTranslation();
  const isPending = refreshState === "pending";
  const iconSize = paneContentToolbarIconSize(compact);
  const freshness = useMemo(
    () => (
      <UsageFreshness
        successfulAt={successfulAt}
        retained={retained}
        style={styles.tooltipText}
        testID="usage-freshness-tooltip"
      />
    ),
    [successfulAt, retained],
  );
  return (
    <ToolbarButton
      label={`${t("providerUsage.refresh")} ${sourceLabel}`}
      tooltip={freshness}
      tooltipSide="top"
      compact={compact}
      disabled={isPending}
      onPress={onRefresh}
      style={compact ? styles.refreshButtonCompact : styles.refreshButton}
      testID="usage-refresh"
    >
      {isPending ? (
        <ThemedLoadingSpinner size={iconSize} uniProps={extraMutedIconColorMapping} />
      ) : (
        <ThemedRotateCw size={iconSize} uniProps={extraMutedIconColorMapping} />
      )}
    </ToolbarButton>
  );
}

/** The freshness wording, shared by the line on the settings card and the console's merged line. */
function useFreshnessText(successfulAt: string | null, retained: boolean): string {
  const { t } = useTranslation();
  const now = useRelativeTimeTick({ enabled: successfulAt != null });
  const relativeTime = formatAgo(successfulAt, now, t);
  return relativeTime
    ? t(retained ? "providerUsage.timing.lastUpdated" : "providerUsage.timing.updated", {
        relativeTime,
      })
    : t("providerUsage.timing.noSuccessfulUpdate");
}

/** Its own component so the relative-time clock re-renders one `<Text>`, not the card. */
function UsageFreshness({
  successfulAt,
  retained,
  style,
  testID,
}: {
  successfulAt: string | null;
  retained: boolean;
  style: StyleProp<TextStyle>;
  testID: string;
}) {
  const freshness = useFreshnessText(successfulAt, retained);
  return (
    <Text style={style} numberOfLines={1} testID={testID}>
      {freshness}
    </Text>
  );
}

/**
 * THOR(ux-v2) R1-15: the console card's one secondary line — "更新于 刚刚 · 账号".
 * Two separate lines cost the second card its place on screen; the account name is the only
 * other thing the footer carried, so it joins the freshness.
 */
function UsageMetaLine({
  successfulAt,
  retained,
  account,
  testID,
}: {
  successfulAt: string | null;
  retained: boolean;
  account: string | null;
  testID: string;
}) {
  const freshness = useFreshnessText(successfulAt, retained);
  const text = [freshness, account].filter(Boolean).join(" · ");
  return (
    <Text style={styles.metaConsole} numberOfLines={1} ellipsizeMode="tail" testID={testID}>
      {text}
    </Text>
  );
}

// The Refresh glyph lands on the card's right rail and the header keeps its text height;
// the button's larger hitbox overhangs both instead of pushing them.
function iconHitboxOverhang(compact: boolean) {
  const overhang =
    (smallIconButtonChromeFrameSize(compact) - iconButtonChromeGlyphSize("small", compact)) / 2;
  return { marginRight: -overhang, marginVertical: -overhang };
}

const styles = StyleSheet.create((theme) => ({
  container: {
    gap: theme.spacing[3],
  },
  // The gap is one step under the card padding: window rows add their own vertical padding.
  containerPadded: {
    gap: theme.spacing[3],
    paddingVertical: theme.spacing[4],
    paddingHorizontal: theme.spacing[4],
  },
  containerCompact: {
    gap: theme.spacing[3],
  },
  // THOR(ux-v2) S-09: the console tab's card owns no padding — the card frame in `UsageList` does.
  // THOR(ux-v2) S-09/R1-15: the console tab's card owns no padding — the card frame in `UsageList`
  // does. The 4dp gaps are what keeps a card with a two-line error at 122dp, under R1-15's 128dp.
  containerConsole: {
    gap: theme.spacing[1],
    paddingVertical: 0,
    paddingHorizontal: 0,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
  },
  // THOR(ux-v2) S-09: one 40dp title row; the 44dp refresh target overhangs it, nothing is clipped.
  headerConsole: {
    height: 40,
  },
  name: {
    flexShrink: 1,
    color: theme.colors.foreground,
    fontSize: theme.fontSize.base,
  },
  // THOR(ux-v2) R1-15: the provider name is a list title, not a big target — same as upstream.
  nameConsole: {
    fontSize: theme.fontSize.base,
  },
  headerSpacer: {
    flex: 1,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[1.5],
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.colors.foregroundMuted,
  },
  statusDotAvailable: {
    backgroundColor: theme.colors.statusSuccess,
  },
  statusDotError: {
    backgroundColor: theme.colors.statusDanger,
  },
  statusLabel: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
  },
  // Window rows carry their own vertical padding, which already separates them.
  bars: {
    gap: theme.spacing[1],
  },
  details: {
    gap: theme.spacing[1],
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: theme.spacing[2],
  },
  // THOR(ux-v2) R1-15: a balance row is one 20dp line on the console card.
  detailRowConsole: {
    height: 20,
    alignItems: "center",
  },
  detailLabel: {
    flexShrink: 1,
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
  },
  detailValue: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.sm,
  },
  error: {
    color: theme.colors.palette.red[300],
    fontSize: theme.fontSize.sm,
    lineHeight: theme.fontSize.sm * 1.4,
  },
  // THOR(ux-v2) R1-15: the merged "更新于 刚刚 · 账号" line, one line, ellipsised.
  metaConsole: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
  },
  // THOR(ux-v2) S-09: readable at arm's length on the lower screen, and capped at two lines.
  errorConsole: {
    color: theme.colors.statusDanger,
    fontSize: theme.fontSize.sm,
    lineHeight: theme.fontSize.sm * 1.4,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
  },
  footer: {
    flex: 1,
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
  },
  freshness: {
    flexShrink: 0,
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
  },
  tooltipText: {
    color: theme.colors.popoverForeground,
    fontSize: theme.fontSize.sm,
  },
  refreshButton: iconHitboxOverhang(false),
  refreshButtonCompact: iconHitboxOverhang(true),
}));
