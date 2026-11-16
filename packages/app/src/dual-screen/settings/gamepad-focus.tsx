import type { ReactNode } from "react";
import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useIsFocused } from "expo-router/react-navigation";
import { FocusScrollRegionProvider } from "@/components/ui/focus-scroll-region";
import { ThorFocusRingLayer } from "@/dual-screen/focus/thor-focus-ring";
import { ThorFocusScope } from "@/dual-screen/focus/thor-focus-scope";

/**
 * THOR(pad-bindings): isolate the upper Settings → Gamepad focus ring layer and focus trap from
 * the lower screen's `ConsoleShell` root focus layer (`id = null`) so rings and D-pad moves stay
 * confined to this settings page while dual-screen mode is active.
 */
export const GAMEPAD_RING_LAYER = "gamepad-settings";
export const GAMEPAD_INITIAL_FOCUS_ID = "gamepad-focus-swap-ab";

export interface ThorSettingsGamepadFocusProps {
  active: boolean;
  children: ReactNode;
}

export function ThorSettingsGamepadFocus({
  active,
  children,
}: ThorSettingsGamepadFocusProps): ReactNode {
  if (!active) {
    return children;
  }
  return <ActiveGamepadFocusScope>{children}</ActiveGamepadFocusScope>;
}

function ActiveGamepadFocusScope({ children }: { children: ReactNode }) {
  const isFocused = useIsFocused();
  return (
    <FocusScrollRegionProvider>
      <ThorFocusScope trap={isFocused} initialFocusId={GAMEPAD_INITIAL_FOCUS_ID}>
        <View style={styles.surface}>
          {children}
          <ThorFocusRingLayer id={GAMEPAD_RING_LAYER} />
        </View>
      </ThorFocusScope>
    </FocusScrollRegionProvider>
  );
}

const styles = StyleSheet.create(() => ({
  surface: {
    flex: 1,
    minHeight: 0,
  },
}));
