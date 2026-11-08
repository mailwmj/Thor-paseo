import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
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
} from "./bottom-confirm-dialog";

/**
 * Renders the lower screen's confirmation queue. Mount once in the bottom provider tree; the sheet
 * draws in that window's own stack (O2's per-window stack ruling) and never uses `Alert.alert`.
 */
export function BottomConfirmDialogHost() {
  const { t } = useTranslation();
  const snapshot = useSyncExternalStore(
    subscribeBottomConfirm,
    getBottomConfirmSnapshot,
    getBottomConfirmSnapshot,
  );

  useEffect(() => resetBottomConfirmDialogs, []);

  const active = snapshot.active;
  const title = active?.input.title ?? "";
  const header = useMemo(() => ({ title }), [title]);
  const settle = useCallback(
    (confirmed: boolean) => {
      if (active) settleBottomConfirm(active.id, confirmed);
    },
    [active],
  );
  const cancel = useCallback(() => settle(false), [settle]);
  const confirm = useCallback(() => settle(true), [settle]);

  if (!active) return null;
  const { input } = active;
  return (
    <AdaptiveModalSheet
      visible
      isCompactLayout
      onClose={cancel}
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
