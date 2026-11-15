import { useCallback, useMemo, useRef, type ReactNode } from "react";
import { Pressable, Text, View, type PressableStateCallbackType } from "react-native";
import type { StyleProp, TextStyle, ViewStyle } from "react-native";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import {
  createControlGeometry,
  controlIconSize,
  type ControlSize,
} from "@/components/ui/control-geometry";
import { useContainedControlSize } from "@/components/ui/control-size";
import type { Theme } from "@/styles/theme";

type SegmentedControlIconRenderer = (props: { color: string; size: number }) => ReactNode;

export interface SegmentedControlOption<T extends string> {
  value: T;
  label: string;
  icon?: SegmentedControlIconRenderer;
  badge?: ReactNode;
  disabled?: boolean;
  testID?: string;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedControlOption<T>[];
  value: T;
  onValueChange: (value: T) => void;
  /**
   * THOR(lower-tabs): 下屏标签栏要能看到“点已选中的那一段”这个事件（再点“更多”回到入口列表）。
   * 上游对已选中段的点击直接忽略，所以做成可选回调，不给任何调用方就等于上游行为。
   */
  onSelectedPress?: () => void;
  /**
   * THOR(ux-v2): the lower screen's focus cursor needs each segment's real rectangle on the surface
   * (card T-04). Reported from the segment itself, so the ring hugs a label of any width. Omitted
   * everywhere else, which is upstream behaviour.
   */
  onSegmentRect?: (value: T, rect: { x: number; y: number; width: number; height: number }) => void;
  /**
   * THOR(ux-v2): decouples the visible selected/hovered pill (`pillHeight`, `paddingHorizontal`)
   * from the `segmentHeight` pressable touch area, and measures `onSegmentRect` from that inner
   * pill instead of the outer touch box. Omitted everywhere else, keeping upstream untouched.
   */
  segmentPill?: {
    segmentHeight: number;
    pillHeight: number;
    paddingHorizontal: number;
  };
  size?: ControlSize;
  hideLabels?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

interface SegmentIconProps {
  icon: SegmentedControlIconRenderer;
  iconSize: number;
  iconColor: string;
}

function SegmentIcon({ icon, iconSize, iconColor }: SegmentIconProps) {
  return <View style={styles.iconContainer}>{icon({ color: iconColor, size: iconSize })}</View>;
}

const ThemedSegmentIcon = withUnistyles(SegmentIcon);

const selectedIconMapping = (theme: Theme) => ({ iconColor: theme.colors.foreground });
const mutedIconMapping = (theme: Theme) => ({ iconColor: theme.colors.foregroundMuted });

export function SegmentedControl<T extends string>({
  options,
  value,
  onValueChange,
  onSelectedPress,
  onSegmentRect,
  segmentPill,
  size: sizeProp,
  hideLabels = false,
  style,
  testID,
}: SegmentedControlProps<T>) {
  const containedSize = useContainedControlSize();
  const size = sizeProp ?? containedSize ?? "md";
  const sizeStyles = {
    sm: { container: styles.containerSm, segment: styles.segmentSm, label: styles.labelSm },
    md: { container: styles.containerMd, segment: styles.segmentMd, label: styles.labelMd },
  }[size];
  const containerSizeStyle = sizeStyles.container;
  const segmentSizeStyle = sizeStyles.segment;
  const labelSizeStyle = sizeStyles.label;
  const iconSize = controlIconSize[size];

  const containerStyle = useMemo(
    () => [styles.container, containerSizeStyle, style],
    [containerSizeStyle, style],
  );

  return (
    <View style={containerStyle} testID={testID}>
      {options.map((option) => {
        const isSelected = option.value === value;

        return (
          <SegmentItem
            key={option.value}
            option={option}
            isSelected={isSelected}
            iconSize={iconSize}
            hideLabels={hideLabels}
            segmentSizeStyle={segmentSizeStyle}
            labelSizeStyle={labelSizeStyle}
            currentValue={value}
            onValueChange={onValueChange}
            onSelectedPress={onSelectedPress}
            onSegmentRect={onSegmentRect}
            segmentPill={segmentPill}
          />
        );
      })}
    </View>
  );
}

function SegmentItem<T extends string>({
  option,
  isSelected,
  iconSize,
  hideLabels,
  segmentSizeStyle,
  labelSizeStyle,
  currentValue,
  onValueChange,
  onSelectedPress,
  onSegmentRect,
  segmentPill,
}: {
  option: SegmentedControlOption<T>;
  isSelected: boolean;
  iconSize: number;
  hideLabels: boolean;
  segmentSizeStyle: StyleProp<ViewStyle>;
  labelSizeStyle: StyleProp<TextStyle>;
  currentValue: T;
  onValueChange: (value: T) => void;
  onSelectedPress?: () => void;
  onSegmentRect?: (value: T, rect: { x: number; y: number; width: number; height: number }) => void;
  segmentPill?: {
    segmentHeight: number;
    pillHeight: number;
    paddingHorizontal: number;
  };
}) {
  // THOR(ux-v2): measured in window coordinates, which on the lower display are the surface's, so
  // the ring lands on the segment without any origin arithmetic here.
  const segmentRef = useRef<View | null>(null);
  const reportRect = useCallback(() => {
    if (!onSegmentRect) return;
    segmentRef.current?.measureInWindow((x, y, width, height) => {
      onSegmentRect(option.value, { x, y, width, height });
    });
  }, [onSegmentRect, option.value]);
  const labelStyle = useMemo(
    () => [styles.label, labelSizeStyle, isSelected && styles.labelSelected],
    [labelSizeStyle, isSelected],
  );
  const handlePress = useCallback(() => {
    if (option.disabled) return;
    if (option.value !== currentValue) {
      onValueChange(option.value);
      return;
    }
    onSelectedPress?.();
  }, [option.disabled, option.value, currentValue, onValueChange, onSelectedPress]);
  const visualStateStyles = useCallback(
    ({ hovered, pressed }: PressableStateCallbackType & { hovered?: boolean }) => [
      isSelected && styles.segmentSelected,
      Boolean(hovered) && !isSelected && styles.segmentHover,
      pressed && !isSelected && styles.segmentPressed,
    ],
    [isSelected],
  );
  const pressableStyle = useCallback(
    (state: PressableStateCallbackType & { hovered?: boolean }) => [
      styles.segment,
      segmentSizeStyle,
      ...visualStateStyles(state),
      option.disabled && styles.segmentDisabled,
    ],
    [option.disabled, segmentSizeStyle, visualStateStyles],
  );
  const touchTargetStyle = useMemo(
    () => [
      styles.segmentTouchTarget,
      segmentPill ? { height: segmentPill.segmentHeight } : undefined,
      option.disabled && styles.segmentDisabled,
    ],
    [option.disabled, segmentPill],
  );
  const innerPillStyle = useMemo(
    () =>
      segmentPill
        ? [
            styles.segment,
            styles.segmentInnerPill,
            {
              height: segmentPill.pillHeight,
              paddingHorizontal: segmentPill.paddingHorizontal,
            },
          ]
        : undefined,
    [segmentPill],
  );
  const accessibilityState = useMemo(
    () => ({ selected: isSelected, disabled: option.disabled }),
    [isSelected, option.disabled],
  );
  const content = (
    <>
      {option.icon ? (
        <ThemedSegmentIcon
          icon={option.icon}
          iconSize={iconSize}
          uniProps={isSelected ? selectedIconMapping : mutedIconMapping}
        />
      ) : null}
      {hideLabels ? null : (
        <Text style={labelStyle} numberOfLines={1}>
          {option.label}
        </Text>
      )}
      {option.badge ? <View style={styles.badgeSlot}>{option.badge}</View> : null}
    </>
  );

  if (segmentPill) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={accessibilityState}
        aria-selected={isSelected}
        disabled={option.disabled}
        testID={option.testID}
        onPress={handlePress}
        style={touchTargetStyle}
      >
        {(state) => (
          <View
            ref={segmentRef}
            onLayout={onSegmentRect ? reportRect : undefined}
            testID={option.testID ? `${option.testID}-pill` : undefined}
            style={[innerPillStyle, ...visualStateStyles(state)]}
          >
            {content}
          </View>
        )}
      </Pressable>
    );
  }

  return (
    <Pressable
      ref={segmentRef}
      onLayout={onSegmentRect ? reportRect : undefined}
      accessibilityRole="button"
      accessibilityState={accessibilityState}
      aria-selected={isSelected}
      disabled={option.disabled}
      testID={option.testID}
      onPress={handlePress}
      style={pressableStyle}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create((theme) => {
  const geometry = createControlGeometry(theme);

  return {
    container: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: "transparent",
      gap: theme.spacing[1],
    },
    containerSm: {
      ...geometry.segmentedContainerSm,
    },
    containerMd: {
      ...geometry.segmentedContainerMd,
    },
    segment: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
      gap: theme.spacing[1],
    },
    segmentTouchTarget: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    },
    segmentInnerPill: {
      borderRadius: theme.borderRadius.full,
    },
    segmentSm: {
      ...geometry.segmentedSegmentSm,
    },
    segmentMd: {
      ...geometry.segmentedSegmentMd,
    },
    segmentSelected: {
      backgroundColor: theme.colors.surface3,
    },
    segmentHover: {
      backgroundColor: theme.colors.surface2,
    },
    segmentPressed: {
      backgroundColor: theme.colors.surface3,
    },
    segmentDisabled: {
      opacity: theme.opacity[50],
    },
    iconContainer: {
      alignItems: "center",
      justifyContent: "center",
    },
    badgeSlot: {
      alignItems: "center",
      justifyContent: "center",
    },
    label: {
      color: theme.colors.foregroundMuted,
      fontWeight: theme.fontWeight.normal,
    },
    labelSm: {
      ...geometry.segmentedLabelSm,
    },
    labelMd: {
      ...geometry.segmentedLabelMd,
    },
    labelSelected: {
      color: theme.colors.foreground,
    },
  };
});
