import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native-unistyles";
import { AdaptiveModalSheet } from "@/components/adaptive-modal-sheet";
import { Button } from "@/components/ui/button";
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
  const snapshot = useSyncExternalStore(
    subscribeBottomConfirm,
    getBottomConfirmSnapshot,
    getBottomConfirmSnapshot,
  );
  const active = snapshot.active;

  const [presented, setPresented] = useState<PresentedConfirm | null>(null);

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

  if (!presented || !request) return null;
  const { input } = request;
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
      testID="bottom-confirm-dialog"
    >
      <Text style={styles.message}>{input.message}</Text>
      <View style={styles.actions}>
        <Button
          variant="secondary"
          style={styles.action}
          onPress={cancel}
          testID="bottom-confirm-cancel"
        >
          {input.cancelLabel ?? t("common.actions.cancel")}
        </Button>
        <Button
          variant={input.destructive ? "destructive" : "default"}
          style={styles.action}
          onPress={confirm}
          testID="bottom-confirm-accept"
        >
          {input.confirmLabel ?? t("common.actions.confirm")}
        </Button>
      </View>
    </AdaptiveModalSheet>
  );
}

const styles = StyleSheet.create((theme) => ({
  message: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.base,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
    marginTop: theme.spacing[4],
  },
  action: {
    flex: 1,
  },
}));
