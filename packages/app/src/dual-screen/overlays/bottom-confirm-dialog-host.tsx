import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { Text, useWindowDimensions, View } from "react-native";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native-unistyles";
import { X } from "lucide-react-native";
import { AdaptiveModalSheet } from "@/components/adaptive-modal-sheet";
import { Button } from "@/components/ui/button";
import { PressHighlight } from "@/components/ui/press-highlight";
import { ThorFocusRingLayer } from "../focus/thor-focus-ring";
import { ThorFocusTarget } from "../focus/thor-focus-target";
import { useThorFocusTrapBridge } from "../focus/thor-focus-scope";
import { KeyHint } from "../shared/key-hint";
import { THOR_BOTTOM, thorBottomType } from "../shared/thor-ui";
import {
  getBottomConfirmSnapshot,
  resetBottomConfirmDialogs,
  settleBottomConfirm,
  subscribeBottomConfirm,
  type BottomConfirmRequest,
} from "./bottom-confirm-dialog";

interface PresentedConfirm {
  request: BottomConfirmRequest;
  /** False once this request is done and its sheet is animating out. */
  visible: boolean;
}

/** Drag handle (gorhom's own) above the content. */
const SHEET_HANDLE_HEIGHT = 24;
const TITLE_ROW_HEIGHT = 48;
const LINE_HEIGHT = 24;
/** Body bottom padding; the title row carries its own height. */
const BODY_BOTTOM_PADDING = 12;
/** Action bar: 32dp buttons on a 44dp bar, which already carries its 1px top border. */
const ACTION_BAR_HEIGHT = THOR_BOTTOM.actionBarHeight;
/** `theme.borderRadius.lg`; a stylesheet value cannot be read outside one. */
const SHEET_ACTION_RADIUS = 8;
/** The pad's two face buttons, drawn before the labels they trigger. */
const CANCEL_KEY_HINT = <KeyHint letter="B" />;
const CONFIRM_KEY_HINT = <KeyHint letter="A" tone="onAccent" />;
const MIN_SNAP_PERCENT = 30;
const MAX_SNAP_PERCENT = 90;
/** The cursor ids of the sheet's two buttons; Ⓐ is where the cross starts (card S-12). */
const CANCEL_FOCUS_ID = "bottom-confirm-cancel-focus";
const ACCEPT_FOCUS_ID = "bottom-confirm-accept-focus";
/**
 * 卡 R2-03：32dp 按钮的命中区上下各 6dp 撑满 44dp 的条高，左右各 8dp（与按钮间距一致）。
 */
const ACTION_HIT_SLOP = {
  top: THOR_BOTTOM.actionHitSlopVertical,
  bottom: THOR_BOTTOM.actionHitSlopVertical,
  left: THOR_BOTTOM.actionHitSlopHorizontal,
  right: THOR_BOTTOM.actionHitSlopHorizontal,
} as const;

/**
 * The sheet height a structured confirmation needs, in dp.
 *
 * `AdaptiveModalSheet`'s compact branch sizes to its snap points rather than to its content
 * (`enableDynamicSizing` is off for every sheet it draws), so the height is derived here from what
 * the body will draw: a three-line commit confirmation is ~220dp instead of the 65% detent the
 * dialog used to take (card S-07).
 */
export function confirmSheetHeightDp(lineCount: number): number {
  return (
    SHEET_HANDLE_HEIGHT +
    TITLE_ROW_HEIGHT +
    lineCount * LINE_HEIGHT +
    BODY_BOTTOM_PADDING +
    ACTION_BAR_HEIGHT
  );
}

/** The line count's height as the snap point the compact sheet takes, clamped to a sane sheet. */
export function confirmSheetSnapPercent(lineCount: number, windowHeight: number): number {
  if (windowHeight <= 0) return MAX_SNAP_PERCENT;
  const percent = Math.round((confirmSheetHeightDp(lineCount) / windowHeight) * 100);
  return Math.min(MAX_SNAP_PERCENT, Math.max(MIN_SNAP_PERCENT, percent));
}

/**
 * Renders the lower screen's confirmation queue. Mount once in the bottom provider tree; the sheet
 * draws in that window's own stack (O2's per-window stack ruling) and never uses `Alert.alert`.
 *
 * Presentation follows the request, not the head of the queue. The sheet on screen keeps the
 * request it was opened for until it has finished dismissing, and only then does the next request
 * mount in its place; the queue advances on settle (`bottom-confirm-dialog.ts`), which is what
 * makes a second confirm wait behind the first.
 *
 * One `visible: true` sheet reused for every request was the bug: `visibility-tracker.ts:129-136`
 * parks a dismissed sheet in `dismissing` and only presents again after it sees `visible: false`,
 * so a request queued behind a backdrop, swipe or Back close stayed in a sheet already gone.
 * Because each request mounts its own sheet, a callback arriving after its request settled can only
 * touch that request's presentation, never the next one.
 */
export function BottomConfirmDialogHost() {
  const { t } = useTranslation();
  const windowHeight = useWindowDimensions().height;
  const snapshot = useSyncExternalStore(
    subscribeBottomConfirm,
    getBottomConfirmSnapshot,
    getBottomConfirmSnapshot,
  );
  const active = snapshot.active;

  const [presented, setPresented] = useState<PresentedConfirm | null>(null);
  // The sheet renders on the far side of gorhom's portal, so the trap's scope has to travel with
  // it: `bridge` re-provides it around the content, and around the footer the sheet draws outside
  // that bridge (card R2-03). The trap is open only while a panel is.
  const bridge = useThorFocusTrapBridge(presented !== null);

  useEffect(() => resetBottomConfirmDialogs, []);

  // Present the head of the queue once no sheet is on screen. `presented` clears only after a
  // teardown, so the next request opens a sheet whose tracker is closed rather than dismissing.
  useEffect(() => {
    if (presented !== null || !active) return;
    setPresented({ request: active, visible: true });
  }, [active, presented]);

  // A request that left the head of the queue by another route (a settle from outside its sheet)
  // stops being drawn; its teardown then presents whatever is next.
  useEffect(() => {
    if (!presented?.visible) return;
    if (active?.id === presented.request.id) return;
    setPresented((current) => (current ? { ...current, visible: false } : current));
  }, [active, presented]);

  const close = useCallback((id: number, confirmed: boolean) => {
    // The store ignores a request that is no longer active, so a late close cannot settle the next
    // one; the same id decides whether this sheet is still the one on screen.
    settleBottomConfirm(id, confirmed);
    setPresented((current) =>
      current?.request.id === id ? { ...current, visible: false } : current,
    );
  }, []);

  const dismissed = useCallback((id: number) => {
    setPresented((current) => (current?.request.id === id ? null : current));
  }, []);

  const request = presented?.request ?? null;
  const cancel = useCallback(() => {
    if (request) close(request.id, false);
  }, [close, request]);
  const confirm = useCallback(() => {
    if (request) close(request.id, true);
  }, [close, request]);
  const handleDismiss = useCallback(() => {
    if (request) dismissed(request.id);
  }, [dismissed, request]);

  const title = request?.input.title ?? "";
  const header = useMemo(() => ({ title }), [title]);
  const bodyLines = request?.input.bodyLines ?? null;
  const snapPoints = useMemo(() => {
    if (!bodyLines || bodyLines.length === 0) return undefined;
    return [`${confirmSheetSnapPercent(bodyLines.length, windowHeight)}%`];
  }, [bodyLines, windowHeight]);

  // THOR(compact-actions): the sheet's actions are the compact bar the cards and the Git page use —
  // 32dp buttons on a 44dp line, hung on its right end, the dismiss-shaped one on ghost (card R2-03).
  const footer = useMemo(
    () => (
      // The sheet is drawn above the lower screen's own tree, so its rings are drawn here, above
      // its own panel, instead of by the root overlay behind it (card R1-02).
      <View style={[styles.focusRow, styles.footerRow]}>
        <ConfirmFocus focusId={CANCEL_FOCUS_ID} onActivate={cancel}>
          <Button
            variant="ghost"
            style={styles.action}
            hitSlop={ACTION_HIT_SLOP}
            leftIcon={bodyLines ? CANCEL_KEY_HINT : undefined}
            onPress={cancel}
            testID="bottom-confirm-cancel"
          >
            {request?.input.cancelLabel ?? t("common.actions.cancel")}
          </Button>
        </ConfirmFocus>
        <ConfirmFocus focusId={ACCEPT_FOCUS_ID} onActivate={confirm} initial>
          <Button
            // A request that says it is destructive keeps the destructive tone (card R2-03).
            variant={request?.input.destructive ? "destructive" : "default"}
            style={styles.action}
            hitSlop={ACTION_HIT_SLOP}
            leftIcon={bodyLines ? CONFIRM_KEY_HINT : undefined}
            onPress={confirm}
            testID="bottom-confirm-accept"
          >
            {request?.input.confirmLabel ?? t("common.actions.confirm")}
          </Button>
        </ConfirmFocus>
        <ThorFocusRingLayer />
      </View>
    ),
    [bodyLines, cancel, confirm, request, t],
  );

  if (!presented || !request) return null;
  const { input } = request;
  if (bodyLines) {
    return (
      <AdaptiveModalSheet
        key={request.id}
        visible={presented.visible}
        isCompactLayout
        onClose={cancel}
        onDismiss={handleDismiss}
        snapPoints={snapPoints}
        contentStyle={styles.structuredContent}
        footer={bridge(footer)}
        footerContainerStyle={styles.actionBar}
        testID="bottom-confirm-dialog"
        contextBridge={bridge}
      >
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={1}>
            {input.title}
          </Text>
          <PressHighlight
            accessibilityRole="button"
            accessibilityLabel={t("common.actions.close")}
            onPress={cancel}
            testID="bottom-confirm-close"
            style={styles.closeButton}
            highlightStyle={styles.closeButtonHighlight}
          >
            <X
              size={styles.closeIcon.width}
              color={styles.closeIcon.color}
              strokeWidth={styles.closeIcon.strokeWidth}
            />
          </PressHighlight>
        </View>
        <View style={styles.lines} testID="bottom-confirm-lines">
          {bodyLines.map((line, index) => (
            <Text key={line} style={index === 0 ? styles.subjectLine : styles.detailLine}>
              {line}
            </Text>
          ))}
        </View>
      </AdaptiveModalSheet>
    );
  }

  return (
    <AdaptiveModalSheet
      // One instance per request: no request inherits the previous sheet's tracker phase, and a
      // teardown callback stays bound to the request that produced it.
      key={request.id}
      visible={presented.visible}
      isCompactLayout
      onClose={cancel}
      onDismiss={handleDismiss}
      header={header}
      footer={bridge(footer)}
      footerContainerStyle={styles.actionBar}
      testID="bottom-confirm-dialog"
      contextBridge={bridge}
    >
      <Text style={styles.message}>{input.message}</Text>
    </AdaptiveModalSheet>
  );
}

/**
 * A sheet button the lower screen's cursor can stand on (card S-12). The ring around it is drawn by
 * the layer next to it, above the panel the button is in (card R1-02).
 */
function ConfirmFocus({
  focusId,
  onActivate,
  initial = false,
  children,
}: {
  focusId: string;
  onActivate: () => void;
  initial?: boolean;
  children: ReactNode;
}) {
  return (
    <ThorFocusTarget
      focusId={focusId}
      onActivate={onActivate}
      initial={initial}
      radius={SHEET_ACTION_RADIUS}
      // The button is drawn as a pill, so its ring is one too (card R1-04).
      shape="pill"
    >
      {children}
    </ThorFocusTarget>
  );
}

const styles = StyleSheet.create((theme) => ({
  message: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.base,
  },
  // The sheet is above the root overlay, so its rings are drawn inside this row (card R1-02): the
  // row is what they are measured against, and its 8dp of footer padding is where they sit.
  focusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
  },
  // The footer bar's row takes the height it is given (the bar's 44 minus its 6dp either side), so
  // the buttons sit on the bar's own line instead of sinking into the sheet's leftover space, and
  // they hang on its right end like the cards' and the Git page's (card R2-03).
  footerRow: {
    flexGrow: 1,
    justifyContent: "flex-end",
  },
  // THOR(compact-actions): as wide as its label, 32dp tall, hung on the row's right end.
  action: {
    height: THOR_BOTTOM.actionButtonHeight,
    minHeight: THOR_BOTTOM.actionButtonHeight,
    minWidth: 72,
    paddingHorizontal: THOR_BOTTOM.gutter,
  },
  // The sheet's own content inset is for a card body; this layout owns its rows' rails.
  structuredContent: {
    padding: 0,
    gap: 0,
  },
  titleRow: {
    height: TITLE_ROW_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: THOR_BOTTOM.gutter,
    paddingRight: theme.spacing[1],
    gap: theme.spacing[2],
  },
  title: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
    // 卡片 R1-08: 下屏只剩 `glance` 还留在 `lg` 上，对话框标题是这块面板唯一的大目标。
    fontSize: theme.fontSize[thorBottomType.glance],
    fontWeight: theme.fontWeight.medium,
    color: theme.colors.foreground,
  },
  closeButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: theme.borderRadius.lg,
  },
  closeButtonHighlight: {
    backgroundColor: theme.colors.interactionHighlight,
  },
  closeIcon: {
    width: theme.iconSize.lg,
    color: theme.colors.foregroundMuted,
    strokeWidth: 1.5,
  },
  lines: {
    paddingHorizontal: THOR_BOTTOM.gutter,
    paddingBottom: BODY_BOTTOM_PADDING,
    gap: theme.spacing[0.5],
  },
  subjectLine: {
    fontSize: theme.fontSize.base,
    lineHeight: LINE_HEIGHT,
    color: theme.colors.foreground,
  },
  detailLine: {
    fontSize: theme.fontSize.base,
    lineHeight: LINE_HEIGHT,
    color: theme.colors.foregroundMuted,
  },
  actionBar: {
    height: ACTION_BAR_HEIGHT,
    paddingVertical: (THOR_BOTTOM.actionBarHeight - THOR_BOTTOM.actionButtonHeight) / 2,
    paddingHorizontal: THOR_BOTTOM.gutter,
    gap: theme.spacing[2],
    justifyContent: "flex-end",
  },
}));
