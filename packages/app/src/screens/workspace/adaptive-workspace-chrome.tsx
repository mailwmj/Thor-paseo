import { useCallback, useState, type ReactNode } from "react";
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from "react-native";
import { selectWorkspaceChrome, shouldUseCompactWorkspaceHeader } from "./workspace-tab-layout";
import { WorkspaceTabMeasurementScope } from "./workspace-desktop-tabs-row";
import type { WorkspaceTabDescriptor } from "./workspace-tabs-types";

/**
 * Shows `children` (full header and tab rail) or `compactHeader` below the compact width.
 * Without a compact header it always shows `children`, keeping the same tree so they never remount.
 */
export function AdaptiveWorkspaceChrome({
  compactHeader,
  children,
  // THOR(top-clean): 外部传入的顶部 safe area 样式（双屏桌面端在状态栏下保留 inset）
  style,
}: {
  compactHeader: ReactNode | null;
  children: ReactNode;
  // THOR(top-clean): 外部传入的顶部 safe area 样式
  style?: StyleProp<ViewStyle>;
}) {
  const [width, setWidth] = useState<number | null>(null);
  const measure = useCallback((event: LayoutChangeEvent) => {
    const measured = event.nativeEvent.layout.width;
    if (measured > 0) setWidth(measured);
  }, []);
  const isCompact = width !== null && shouldUseCompactWorkspaceHeader(width);
  return (
    <WorkspaceTabMeasurementScope>
      {/* THOR(top-clean): 紧凑头部自己处理 inset，所以紧凑时不加 padding */}
      <View onLayout={measure} style={isCompact ? undefined : style}>
        {compactHeader === null
          ? children
          : selectWorkspaceChrome({ width, compact: compactHeader, full: children })}
      </View>
    </WorkspaceTabMeasurementScope>
  );
}

/** One pane's tabs, as its compact tab switcher and pane menu need them. */
export interface WorkspaceCompactHeaderTabs {
  tabs: WorkspaceTabDescriptor[];
  activeTabKey: string;
  actions: WorkspaceCompactHeaderActions;
}

export interface WorkspaceCompactHeaderActions {
  pane?: {
    id: string;
    splitRight?: () => void;
    splitDown?: () => void;
    toggleMaximized?: () => void;
    maximized: boolean;
  };
  closeAbove: (key: string) => Promise<void> | void;
  closeBelow: (key: string) => Promise<void> | void;
  closeOthers: (key: string) => Promise<void> | void;
}
