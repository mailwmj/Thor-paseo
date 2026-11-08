import { useCallback, useEffect, useRef } from "react";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { Portal } from "@gorhom/portal";
import { AdaptiveModalSheet, type SheetHeader } from "@/components/adaptive-modal-sheet";
import {
  Autocomplete,
  type AutocompleteOption,
  type AutocompleteStatus,
} from "@/components/ui/autocomplete";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { EditingTextInput, type EditingTextInputHandle } from "@/components/ui/text-input";
import { ComposerDock } from "@/composer/dock";
import { useIsCompactFormFactor } from "@/constants/layout";
import { useFilePicker } from "@/hooks/use-file-picker";
import { useImageAttachmentPicker } from "@/hooks/use-image-attachment-picker";
import { confirmDialog } from "@/utils/confirm-dialog";
import { BOTTOM_PORTAL_HOST } from "./providers";
import { useBottomImeStore } from "./ime-bridge";
import { describeError, labLog, useOverlayLabStore } from "./store";

const PORTAL_OPTIONS: AutocompleteOption[] = [
  { id: "one", label: "下屏 Portal 第一行", icon: "command" },
  { id: "two", label: "下屏 Portal 第二行", icon: "skill" },
  { id: "three", label: "下屏 Portal 第三行", icon: "file" },
];
const PORTAL_STATUS: AutocompleteStatus = { kind: "empty", message: "lab" };
const SHEET_HEADER: SheetHeader = { title: "O2 下屏 Sheet" };
const SHEET_SNAP_POINTS = ["45%", "75%"];
const CONFIRM_HEADER: SheetHeader = { title: "O4 下屏确认" };

function ignoreSelect(): void {}

/** O1: a real Portal from the bottom root's own provider, into the bottom root's own host. */
export function PortalCase({ visible }: { visible: boolean }) {
  if (!visible) return null;
  return (
    <Portal hostName={BOTTOM_PORTAL_HOST}>
      <View style={styles.portalBox} testID="thor-lab-portal">
        <Text style={styles.portalTitle}>O1 下屏 Portal</Text>
        <Autocomplete
          options={PORTAL_OPTIONS}
          selectedIndex={0}
          onSelect={ignoreSelect}
          status={PORTAL_STATUS}
          maxHeight={132}
        />
        <Button variant="default" size="sm" onPress={logPortalTap} testID="thor-lab-portal-button">
          O1 点我（证明触摸到达 Portal）
        </Button>
      </View>
    </Portal>
  );
}

function logPortalTap(): void {
  labLog("O1", "Portal 内的按钮被点击（触摸到达 Portal 子树）");
}

/**
 * O2: the composer's model-selector shell (`AdaptiveModalSheet` → `IsolatedBottomSheetModal`),
 * presented inside the bottom root's own `BottomSheetModalProvider`.
 */
export function SheetCase({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const compact = useIsCompactFormFactor();
  useEffect(() => {
    if (visible) labLog("O2", `sheet 打开时 compact=${compact}`);
  }, [compact, visible]);
  return (
    <AdaptiveModalSheet
      header={SHEET_HEADER}
      visible={visible}
      onClose={onClose}
      onDismiss={onClose}
      snapPoints={SHEET_SNAP_POINTS}
      testID="thor-lab-sheet"
    >
      <View style={styles.sheetBody}>
        <Text style={styles.sheetLine}>这是 composer 模型选择器的同一套 sheet 外壳。</Text>
        <Button variant="secondary" size="sm" onPress={onClose} testID="thor-lab-sheet-close">
          关闭 sheet
        </Button>
      </View>
    </AdaptiveModalSheet>
  );
}

/** O3: the shared `Modal` wrapper that every native dialog in the app returns. */
export function ModalCase({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalCard} testID="thor-lab-modal">
          <Text style={styles.modalTitle}>O3 RN Modal</Text>
          <Button variant="secondary" size="sm" onPress={onClose} testID="thor-lab-modal-close">
            关闭 Modal
          </Button>
        </View>
      </View>
    </Modal>
  );
}

/** O4: the real confirm dialog. The native path is `Alert.alert`. */
export async function runAlertCase(): Promise<void> {
  labLog("O4", "confirmDialog 打开");
  try {
    const confirmed = await confirmDialog({
      title: "O4 Alert",
      message: "下屏的 Alert 出现在哪块屏？",
      confirmLabel: "确定",
      cancelLabel: "取消",
    });
    labLog("O4", `确认结果 ${confirmed}`);
  } catch (error) {
    labLog("O4", `异常 ${describeError(error)}`);
  }
}

/**
 * O4 桥接原型：`confirmDialog` 的原生路径是 `Alert.alert`，在这台机器上它会开到上屏（O4 证据）。
 * 这个替身把同一个问题放到下屏自己的 sheet 里，返回值保持 `Promise<boolean>`，所以调用点不用改。
 */
export function BottomConfirmCase({
  visible,
  onCancel,
  onConfirm,
}: {
  visible: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <AdaptiveModalSheet
      header={CONFIRM_HEADER}
      visible={visible}
      onClose={onCancel}
      onDismiss={onCancel}
      snapPoints={SHEET_SNAP_POINTS}
      testID="thor-lab-bottom-confirm"
    >
      <View style={styles.sheetBody}>
        <Text style={styles.sheetLine}>下屏自己的确认框，替代 Alert.alert。</Text>
        <View style={styles.row}>
          <Button variant="secondary" size="sm" onPress={onCancel} testID="thor-lab-confirm-cancel">
            取消
          </Button>
          <Button variant="default" size="sm" onPress={onConfirm} testID="thor-lab-confirm-ok">
            确定
          </Button>
        </View>
      </View>
    </AdaptiveModalSheet>
  );
}

/**
 * O5: the two picker call sites the composer's attachment menu uses. The system picker window is
 * not ours, so the evidence is which display it opens on and where focus lands afterwards.
 */
export function PickerCase() {
  const { pickFiles } = useFilePicker();
  const { pickImages } = useImageAttachmentPicker();

  const onPickFiles = useCallback(() => {
    labLog("O5", "DocumentPicker 打开");
    void pickFiles()
      .then((files) => labLog("O5", `文件返回 ${files?.length ?? 0} 个`))
      .catch((error: unknown) => labLog("O5", `文件异常 ${describeError(error)}`));
  }, [pickFiles]);

  const onPickImages = useCallback(() => {
    labLog("O5", "ImagePicker 打开");
    void pickImages()
      .then((images) => labLog("O5", `图片返回 ${images?.length ?? 0} 张`))
      .catch((error: unknown) => labLog("O5", `图片异常 ${describeError(error)}`));
  }, [pickImages]);

  return (
    <View style={styles.row}>
      <Button variant="secondary" size="sm" onPress={onPickFiles} testID="thor-lab-pick-files">
        O5 文件
      </Button>
      <Button variant="secondary" size="sm" onPress={onPickImages} testID="thor-lab-pick-images">
        O5 图片
      </Button>
    </View>
  );
}

/**
 * O6: the real `ComposerDock` — stationary viewport, keyboard translate surface and bounded
 * composer — mounted in the bottom root over the bottom root's own `KeyboardShiftProvider`.
 */
export function DockCase({ onDismiss }: { onDismiss: () => void }) {
  const inputRef = useRef<EditingTextInputHandle>(null);
  // 桥接原型：用本层窗口实测的 IME 高度把 dock 抬起来。ComposerDock 自己的键盘位移在这层恒为 0。
  const imeDp = useBottomImeStore((state) => state.bottomDp);
  const onSend = useCallback(() => {
    labLog("O6", `dock 发送 "${inputRef.current?.getText() ?? ""}"`);
    inputRef.current?.reset();
  }, []);

  return (
    <View style={[styles.dockHost, { paddingBottom: imeDp }]}>
      <ComposerDock>
        <View style={styles.dockContent}>
          <Text style={styles.dockLine}>O6 ComposerDock</Text>
          <DockLogStrip />
          <Button variant="secondary" size="sm" onPress={onDismiss} testID="thor-lab-dock-close">
            退出 dock
          </Button>
        </View>
        <View style={styles.dockComposer}>
          <EditingTextInput
            ref={inputRef}
            style={styles.dockInput}
            onSubmitEditing={onSend}
            placeholder="dock 输入"
            testID="thor-lab-dock-input"
          />
          <Button variant="default" size="sm" onPress={onSend} testID="thor-lab-dock-send">
            发送
          </Button>
        </View>
      </ComposerDock>
    </View>
  );
}

/** The lab log is behind the dock, so the dock shows the lines that matter for O6 itself. */
function DockLogStrip() {
  // Selecting a sliced array would return a new identity on every store read, and zustand would
  // re-render forever. Slice after the subscription instead.
  const entries = useOverlayLabStore((state) => state.entries).slice(0, 4);
  return (
    <View style={styles.dockLog}>
      {entries.map((entry) => (
        <Text key={entry.id} style={styles.dockLogLine} numberOfLines={2}>
          {`${entry.at} ${entry.source} ${entry.message}`}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  portalBox: {
    position: "absolute",
    left: 24,
    right: 24,
    bottom: 24,
    padding: theme.spacing[3],
    borderRadius: theme.borderRadius.lg,
    backgroundColor: theme.colors.surface2,
    borderWidth: 1,
    borderColor: theme.colors.border,
    gap: theme.spacing[2],
  },
  portalTitle: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.sm,
    fontWeight: theme.fontWeight.semibold,
  },
  sheetBody: {
    padding: theme.spacing[4],
    gap: theme.spacing[3],
  },
  sheetLine: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.sm,
  },
  modalBackdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  modalCard: {
    padding: theme.spacing[4],
    gap: theme.spacing[3],
    borderRadius: theme.borderRadius.xl,
    backgroundColor: theme.colors.surface1,
  },
  modalTitle: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.base,
  },
  row: {
    flexDirection: "row",
    gap: theme.spacing[2],
  },
  dockHost: {
    flex: 1,
  },
  dockContent: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing[3],
  },
  dockLine: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.base,
  },
  dockLog: {
    alignSelf: "stretch",
    marginHorizontal: theme.spacing[4],
    padding: theme.spacing[2],
    borderRadius: theme.borderRadius.lg,
    backgroundColor: theme.colors.surface1,
    gap: 2,
  },
  dockLogLine: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
  },
  dockComposer: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
    paddingHorizontal: theme.spacing[3],
  },
  dockInput: {
    flex: 1,
    height: 48,
    paddingHorizontal: theme.spacing[3],
    borderRadius: theme.borderRadius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    color: theme.colors.foreground,
    backgroundColor: theme.colors.surface1,
    fontSize: theme.fontSize.base,
  },
}));
