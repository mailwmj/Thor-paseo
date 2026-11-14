import { useCallback, useState } from "react";
import { Platform, View } from "react-native";
import { useTranslation } from "react-i18next";
import { SettingsCard, SettingsInput, SettingsRow, SettingsSection } from "@/components/settings";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { useToast } from "@/contexts/toast-api-context";
import { hasLingKey, isSpeechSupported, setLingKey } from "@/dual-screen/native";

/** Thor's voice input is supplied by Ling and configured locally on the Android device. */
export function HostVoicePage(_props: { serverId: string }) {
  return (
    <View testID="voice-settings">
      {Platform.OS === "android" ? <LingDictationSettings /> : null}
    </View>
  );
}

function LingDictationSettings() {
  const { t } = useTranslation();
  const toast = useToast();
  const supported = isSpeechSupported();
  const [saved, setSaved] = useState(() => hasLingKey());
  const [value, setValue] = useState("");
  const [inputVersion, setInputVersion] = useState(0);

  const save = useCallback(
    (key: string) => {
      try {
        setLingKey(key);
        setSaved(Boolean(key.trim()));
        setValue("");
        setInputVersion((version) => version + 1);
      } catch (error) {
        toast.error(`${t("settings.voice.saveError")}: ${errorMessage(error)}`);
      }
    },
    [t, toast],
  );

  const saveCurrent = useCallback(() => save(value), [save, value]);
  const remove = useCallback(() => save(""), [save]);

  if (!supported) {
    return <Alert size="md" variant="warning" title={t("message.speech.unavailable")} />;
  }

  return (
    <SettingsSection title={t("settings.voice.dictation.title")} testID="voice-dictation">
      <SettingsCard>
        <SettingsInput
          key={inputVersion}
          label={t("message.speech.lingKey")}
          hint={t("message.speech.lingPrivacy")}
          initialValue=""
          onChangeText={setValue}
          placeholder={t(saved ? "message.speech.lingSaved" : "message.speech.lingEmpty")}
          secureTextEntry
        />
        <SettingsRow label="Ming-3.0-audio-flash">
          <Button disabled={!value.trim()} onPress={saveCurrent}>
            {t("settings.voice.save")}
          </Button>
          {saved ? (
            <Button variant="outline" onPress={remove}>
              {t("message.speech.lingRemove")}
            </Button>
          ) : null}
        </SettingsRow>
      </SettingsCard>
    </SettingsSection>
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
