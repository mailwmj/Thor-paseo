import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { Button } from "@/components/ui/button";
import {
  DEFAULT_FLOATING_PANEL_PORTAL_HOST,
  measureFloatingPanelPortalHost,
  FloatingPanelPortalHost,
} from "@/components/ui/floating-panel-portal";
import { EditingTextInput, type EditingTextInputHandle } from "@/components/ui/text-input";
import { useThorPocStore } from "../poc-store";
import {
  BottomConfirmCase,
  DockCase,
  ModalCase,
  PickerCase,
  PortalCase,
  SheetCase,
  runAlertCase,
} from "./cases";
import { BOTTOM_PORTAL_HOST, OverlayLabProviders } from "./providers";
import { KeyboardShiftProbe, MetricsProbe, SheetQueueIsolationProbe } from "./probes";
import { startBottomImeBridge } from "./ime-bridge";
import { describeRect, labLog, useOverlayLabStore } from "./store";

export interface OverlayLabProps {
  displayId?: number;
  widthPx?: number;
  heightPx?: number;
  densityDpi?: number;
}

/**
 * The temporary P2-01 experiment page for the bottom screen. Every button drives a real Paseo
 * component or the real native call the app makes; the log keeps the screen's own answer next to
 * the screenshot that shows where it drew.
 */
export function OverlayLab(props: OverlayLabProps) {
  return (
    <>
      <SheetQueueIsolationProbe />
      <OverlayLabProviders>
        <OverlayLabBody {...props} />
      </OverlayLabProviders>
    </>
  );
}

function OverlayLabBody({ displayId, widthPx, heightPx, densityDpi }: OverlayLabProps) {
  useEffect(() => startBottomImeBridge(), []);
  const [portalVisible, setPortalVisible] = useState(false);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [dockVisible, setDockVisible] = useState(false);
  const [defaultHostMounted, setDefaultHostMounted] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);

  const togglePortal = useCallback(() => setPortalVisible((value) => !value), []);
  const toggleDefaultHost = useCallback(() => setDefaultHostMounted((value) => !value), []);
  const openSheet = useCallback(() => setSheetVisible(true), []);
  const openModal = useCallback(() => setModalVisible(true), []);
  const openDock = useCallback(() => setDockVisible(true), []);
  const closeSheet = useCallback(() => setSheetVisible(false), []);
  const closeModal = useCallback(() => setModalVisible(false), []);
  const closeDock = useCallback(() => setDockVisible(false), []);
  const measure = useCallback(() => void measureHosts(), []);
  const openAlert = useCallback(() => void runAlertCase(), []);
  const openConfirm = useCallback(() => setConfirmVisible(true), []);
  const cancelConfirm = useCallback(() => {
    setConfirmVisible(false);
    labLog("O4", "下屏确认框：取消");
  }, []);
  const acceptConfirm = useCallback(() => {
    setConfirmVisible(false);
    labLog("O4", "下屏确认框：确定");
  }, []);

  if (dockVisible) return <DockCase onDismiss={closeDock} />;

  return (
    <View style={styles.root} onLayout={logSurfaceLayout}>
      <View style={styles.header}>
        <Text style={styles.title}>
          {`P2-01 浮层实验 display ${displayId ?? "?"} ${widthPx ?? "?"}x${heightPx ?? "?"}px @${densityDpi ?? "?"}`}
        </Text>
      </View>
      <Probes />
      <LabButtons
        portalVisible={portalVisible}
        defaultHostMounted={defaultHostMounted}
        onTogglePortal={togglePortal}
        onToggleDefaultHost={toggleDefaultHost}
        onMeasure={measure}
        onOpenSheet={openSheet}
        onOpenModal={openModal}
        onOpenAlert={openAlert}
        onOpenConfirm={openConfirm}
        onOpenDock={openDock}
      />
      <LogPanel />
      <InputRow />
      <PortalCase visible={portalVisible} />
      <SheetCase visible={sheetVisible} onClose={closeSheet} />
      <ModalCase visible={modalVisible} onClose={closeModal} />
      <BottomConfirmCase
        visible={confirmVisible}
        onCancel={cancelConfirm}
        onConfirm={acceptConfirm}
      />
      {defaultHostMounted ? (
        <FloatingPanelPortalHost name={DEFAULT_FLOATING_PANEL_PORTAL_HOST} />
      ) : null}
    </View>
  );
}

interface LabButtonsProps {
  portalVisible: boolean;
  defaultHostMounted: boolean;
  onTogglePortal: () => void;
  onToggleDefaultHost: () => void;
  onMeasure: () => void;
  onOpenSheet: () => void;
  onOpenModal: () => void;
  onOpenAlert: () => void;
  onOpenConfirm: () => void;
  onOpenDock: () => void;
}

function LabButtons({
  portalVisible,
  defaultHostMounted,
  onTogglePortal,
  onToggleDefaultHost,
  onMeasure,
  onOpenSheet,
  onOpenModal,
  onOpenAlert,
  onOpenConfirm,
  onOpenDock,
}: LabButtonsProps) {
  return (
    <View style={styles.buttons}>
      <Button variant="secondary" size="sm" onPress={onTogglePortal} testID="thor-lab-o1-portal">
        {portalVisible ? "O1 收起 Portal" : "O1 打开 Portal"}
      </Button>
      <Button
        variant="secondary"
        size="sm"
        onPress={onToggleDefaultHost}
        testID="thor-lab-o1-default-host"
      >
        {defaultHostMounted ? "O1 卸下默认 host" : "O1 挂默认 host 名"}
      </Button>
      <Button variant="secondary" size="sm" onPress={onMeasure} testID="thor-lab-o1-measure">
        O1 测量 host
      </Button>
      <Button variant="secondary" size="sm" onPress={onOpenSheet} testID="thor-lab-o2-sheet">
        O2 打开 Sheet
      </Button>
      <Button variant="secondary" size="sm" onPress={onOpenModal} testID="thor-lab-o3-modal">
        O3 打开 Modal
      </Button>
      <Button variant="secondary" size="sm" onPress={onOpenAlert} testID="thor-lab-o4-alert">
        O4 原生 Alert
      </Button>
      <Button variant="secondary" size="sm" onPress={onOpenConfirm} testID="thor-lab-o4-confirm">
        O4 下屏确认
      </Button>
      <PickerCase />
      <Button variant="secondary" size="sm" onPress={onOpenDock} testID="thor-lab-o6-dock">
        O6 挂 ComposerDock
      </Button>
      <Button variant="secondary" size="sm" onPress={onMeasure} testID="thor-lab-o7-metrics">
        O7 记录尺寸
      </Button>
    </View>
  );
}

/** Mounted inside the providers, so every probe reads the contexts it is meant to test. */
function Probes() {
  return (
    <>
      <KeyboardShiftProbe />
      <MetricsProbe />
    </>
  );
}

function LogPanel() {
  const entries = useOverlayLabStore((state) => state.entries);
  return (
    <ScrollView style={styles.log} contentContainerStyle={styles.logContent}>
      {entries.map((entry) => (
        <Text key={entry.id} style={styles.logLine} numberOfLines={3}>
          {`${entry.at} ${entry.source} ${entry.message}`}
        </Text>
      ))}
    </ScrollView>
  );
}

function InputRow() {
  const inputRef = useRef<EditingTextInputHandle>(null);
  const keyLog = useThorPocStore((state) => state.keyLog);
  const lastKey = keyLog[0];
  return (
    <View style={styles.inputRow}>
      <EditingTextInput
        ref={inputRef}
        style={styles.input}
        disableFullscreenUI
        placeholder="O8 拼音输入"
        onFocus={logInputFocus}
        onBlur={logInputBlur}
        testID="thor-lab-input"
      />
      <Text style={styles.keyLine} numberOfLines={2}>
        {lastKey ? `${lastKey.keyName} ${lastKey.action} ${lastKey.window}` : "无手柄键事件"}
      </Text>
    </View>
  );
}

/**
 * O6 桥的输入：这块屏自己的窗口高度。打字时窗口被 IME 挤矮多少，就是这块屏该移动多少。
 * 这个值来自本屏的 onLayout，与键盘库读到的窗口无关。
 */
let lastSurfaceHeight = -1;

function logSurfaceLayout(event: { nativeEvent: { layout: { height: number } } }): void {
  const height = Math.round(event.nativeEvent.layout.height);
  if (height === lastSurfaceHeight) return;
  lastSurfaceHeight = height;
  labLog("O6", `本屏 onLayout 高度=${height}dp`);
}

function logInputFocus(): void {
  labLog("O8", "输入框获得焦点");
}

function logInputBlur(): void {
  labLog("O8", "输入框失去焦点");
}

async function measureHosts(): Promise<void> {
  const [top, bottom] = await Promise.all([
    measureFloatingPanelPortalHost(DEFAULT_FLOATING_PANEL_PORTAL_HOST),
    measureFloatingPanelPortalHost(BOTTOM_PORTAL_HOST),
  ]);
  labLog("O1", `默认 host ${top ? describeRect(top) : "null"}`);
  labLog("O1", `下屏 host ${bottom ? describeRect(bottom) : "null"}`);
}

const styles = StyleSheet.create((theme) => ({
  root: {
    flex: 1,
    backgroundColor: theme.colors.surface0,
    paddingTop: theme.spacing[3],
    gap: theme.spacing[2],
  },
  header: {
    paddingHorizontal: theme.spacing[3],
  },
  title: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.sm,
    fontWeight: theme.fontWeight.semibold,
  },
  buttons: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: theme.spacing[3],
    gap: theme.spacing[2],
  },
  log: {
    flex: 1,
    marginHorizontal: theme.spacing[3],
    borderRadius: theme.borderRadius.lg,
    backgroundColor: theme.colors.surface1,
  },
  logContent: {
    padding: theme.spacing[2],
    gap: 2,
  },
  logLine: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: theme.spacing[3],
    paddingBottom: theme.spacing[3],
    gap: theme.spacing[2],
  },
  input: {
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
  keyLine: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
  },
}));
