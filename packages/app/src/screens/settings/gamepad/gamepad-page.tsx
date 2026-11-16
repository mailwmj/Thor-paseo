import { useCallback } from "react";
import { View } from "react-native";
import { useTranslation } from "react-i18next";
import { SettingsCard, SettingsSection, SettingsSwitch } from "@/components/settings";
import { ThorFocusTarget } from "@/dual-screen/focus/thor-focus-target";
import { useLowerScrollReveal } from "@/dual-screen/keys/lower-scroll-sink";
import { usePadBindings, usePadBindingStore } from "@/dual-screen/keys/pad-binding-store";

const SWAP_AB_FOCUS_ID = "gamepad-focus-swap-ab";

export function GamepadPage() {
  const { t } = useTranslation();
  const bindings = usePadBindings();
  const scrollIntoView = useLowerScrollReveal();

  const handleSwapAB = useCallback((next: boolean) => {
    usePadBindingStore.getState().setSwapAB(next);
  }, []);

  const handleToggleSwapAB = useCallback(() => {
    const store = usePadBindingStore.getState();
    store.setSwapAB(!store.bindings.swapAB);
  }, []);

  return (
    <View testID="gamepad-settings">
      <SettingsSection title={t("settings.gamepad.title")}>
        <SettingsCard>
          <ThorFocusTarget
            key="swap-ab"
            focusId={SWAP_AB_FOCUS_ID}
            onActivate={handleToggleSwapAB}
            initial
            scrollIntoView={scrollIntoView}
          >
            <SettingsSwitch
              label={t("settings.gamepad.swapAB")}
              value={bindings.swapAB}
              onValueChange={handleSwapAB}
              testID="gamepad-swap-ab-row"
            />
          </ThorFocusTarget>
        </SettingsCard>
      </SettingsSection>
    </View>
  );
}
