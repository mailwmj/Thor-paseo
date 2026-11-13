// THOR(terminal-pass-through): the lower input area when the upper screen shows a terminal. The
// typed line and the special keys go to that terminal instead of an agent (P2-UX §5 flow 5).
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { View, type TextInputProps } from "react-native";
import { useTranslation } from "react-i18next";
import { CornerDownLeft, Gamepad2 } from "lucide-react-native";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import { PressHighlight } from "@/components/ui/press-highlight";
import { Button } from "@/components/ui/button";
import { EditingTextInput, type EditingTextInputHandle } from "@/components/ui/text-input";
import { bottomSurfaceFocus } from "@/composer/bottom-surface-focus";
import type { Theme } from "@/styles/theme";
import { terminalSurfaceInput } from "@/terminal/runtime/terminal-surface-input";
import {
  IDLE_TERMINAL_KEY_BAR_STATE,
  pressStickyCtrl,
  pressTerminalKeyBarControl,
  TERMINAL_ENTER_INPUT,
  TERMINAL_KEY_BAR_ROWS,
  terminalKeyBarControlId,
  terminalKeyBarControlLabel,
  type TerminalKeyBarControl,
} from "./terminal-input-model";
import { THOR_BOTTOM } from "../shared/thor-ui";
import { terminalPassThroughMode } from "../keys/terminal-pass-through-mode";
import { useSystemSpeech } from "../speech/use-system-speech";

/** The line editor's frame and the return disc inside it (UX-v2 card R1-12). */
const EDITOR_FRAME_HEIGHT = 52;
const EDITOR_DISC_SIZE = 40;

const ThemedCornerDownLeft = withUnistyles(CornerDownLeft);
const enterGlyphMapping = (theme: Theme) => ({
  color: theme.colors.accentForeground,
  size: theme.iconSize.lg,
});

export interface TerminalComposerProps {
  serverId: string;
  terminalId: string;
}

export function TerminalComposer({ serverId, terminalId }: TerminalComposerProps) {
  const { t } = useTranslation();
  const targetRef = useRef({ serverId, terminalId });
  targetRef.current = { serverId, terminalId };
  const inputRef = useRef<EditingTextInputHandle>(null);
  const textRef = useRef("");
  const keyBarRef = useRef(IDLE_TERMINAL_KEY_BAR_STATE);
  const [ctrlActive, setCtrlActive] = useState(false);
  const [, commit] = useReducer((revision: number) => revision + 1, 0);
  // L3 flips the pass-through from the one key host; the border and the glyph follow it.
  const passThrough = useSyncExternalStore(
    terminalPassThroughMode.subscribe,
    terminalPassThroughMode.getEnabled,
    terminalPassThroughMode.getEnabled,
  );

  // X, and A on the input area, reach this line through the shared hook the chat composer uses.
  // THOR(smallfix-1): the line editor reports its own focus, so the callers can retry a show
  // request the IME dropped on the first press of a cold session.
  useEffect(
    () =>
      bottomSurfaceFocus.register(
        () => inputRef.current?.focus(),
        () => inputRef.current?.isFocused() ?? false,
      ),
    [],
  );

  // The submit path clears the editor before it hands the line over, so the line is captured here.
  const submitLine = useCallback(async (line: string) => {
    if (line.length === 0) return;
    terminalSurfaceInput.sendText(targetRef.current, line);
    terminalSurfaceInput.sendKey(targetRef.current, TERMINAL_ENTER_INPUT);
  }, []);

  const writeText = useCallback((next: string) => {
    const current = textRef.current;
    const sticky = pressStickyCtrl(keyBarRef.current, current, next);
    if (sticky.state !== keyBarRef.current) {
      keyBarRef.current = sticky.state;
      setCtrlActive(false);
      if (sticky.input) {
        // The chord replaces the character: it belongs to the terminal, not to the line. The editor
        // already took the keystroke, so put it back to the text the line still holds.
        terminalSurfaceInput.sendKey(targetRef.current, sticky.input);
        inputRef.current?.replaceText(current);
        return;
      }
    }
    if (current === next) return;
    textRef.current = next;
    commit();
  }, []);

  const submit = useCallback(() => {
    const line = textRef.current;
    if (line.length === 0) return;
    textRef.current = "";
    inputRef.current?.reset();
    // A hairline later, the editor has dropped the line and the caret stays at its start.
    commit();
    void submitLine(line);
  }, [submitLine]);

  const pressControl = useCallback((control: TerminalKeyBarControl) => {
    const result = pressTerminalKeyBarControl(keyBarRef.current, control);
    keyBarRef.current = result.state;
    setCtrlActive(result.state.ctrl);
    if (result.input) terminalSurfaceInput.sendKey(targetRef.current, result.input);
  }, []);

  // THOR(speech) P2-16: a held X talks into this line instead of the chat box. The words land after
  // what is already typed, no key follows them, and a sticky Ctrl is spent by the typing.
  const readSpeechText = useCallback(() => {
    const text = textRef.current;
    return { text, caret: text.length };
  }, []);
  const writeSpeechText = useCallback((text: string) => {
    keyBarRef.current = IDLE_TERMINAL_KEY_BAR_STATE;
    setCtrlActive(false);
    textRef.current = text;
    inputRef.current?.replaceText(text);
    commit();
  }, []);
  // The terminal line is always the lower screen's own input, and it is never read-only.
  useSystemSpeech({
    bottomSurface: true,
    readOnly: false,
    read: readSpeechText,
    write: writeSpeechText,
  });

  const handleSubmitEditing = useCallback<NonNullable<TextInputProps["onSubmitEditing"]>>(
    () => submit(),
    [submit],
  );

  // S-11: while the pad types into this terminal, the editor says so in front of the text.
  const inputLeading = passThrough ? (
    <View style={styles.leading} pointerEvents="none" testID="terminal-pass-through-mark">
      <Gamepad2 size={18} color={styles.passThroughGlyph.color} />
    </View>
  ) : null;

  const empty = textRef.current.length === 0;
  const discAccessibilityState = useMemo(() => ({ disabled: empty }), [empty]);

  // P2-UX §4: the pad reaches this terminal through the one gamepad subscriber in
  // `dual-screen/keys` (P2-13b). A second subscriber here would act on the same press twice.
  return (
    <View style={styles.container}>
      <View style={styles.keyBar} testID="terminal-special-keys">
        {TERMINAL_KEY_BAR_ROWS.map((row) => (
          <View key={row.map(terminalKeyBarControlId).join(":")} style={styles.keyBarRow}>
            {row.map((control) => (
              <TerminalKeyButton
                key={terminalKeyBarControlId(control)}
                control={control}
                active={control.type === "modifier" && ctrlActive}
                passThrough={passThrough}
                onPress={pressControl}
              />
            ))}
          </View>
        ))}
      </View>
      <View style={styles.editorFrame} testID="terminal-line-editor">
        {inputLeading}
        <EditingTextInput
          ref={inputRef}
          style={styles.editorText}
          initialValue=""
          multiline={false}
          numberOfLines={1}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="send"
          placeholder={t("composer.placeholders.terminal")}
          placeholderTextColor={styles.placeholderColor.color}
          accessibilityLabel={t("composer.input.terminalAccessibilityLabel")}
          onChangeText={writeText}
          onSubmitEditing={handleSubmitEditing}
          testID="terminal-line-input"
        />
        <PressHighlight
          accessibilityRole="button"
          accessibilityLabel={t("composer.input.send")}
          accessibilityState={discAccessibilityState}
          disabled={empty}
          onPress={submit}
          style={[styles.enterButton, empty && styles.enterButtonDisabled]}
          testID="terminal-enter"
        >
          <ThemedCornerDownLeft uniProps={enterGlyphMapping} />
        </PressHighlight>
      </View>
    </View>
  );
}

/** One key of the bar. Six share a row, so each takes a sixth of it. */
function TerminalKeyButton({
  control,
  active,
  passThrough,
  onPress,
}: {
  control: TerminalKeyBarControl;
  active: boolean;
  /** S-11: the pad is typing into the terminal, so every key carries the accent border. */
  passThrough: boolean;
  onPress: (control: TerminalKeyBarControl) => void;
}) {
  const handlePress = useCallback(() => onPress(control), [control, onPress]);
  const accessibilityState = useMemo(() => ({ selected: active }), [active]);
  return (
    <Button
      variant="ghost"
      // THOR(terminal-composer): two rows of touch-sized keys plus the line editor do not fit above
      // the keyboard, so the pad uses the design system's tight-chrome size.
      size="sm"
      // THOR(ux-v2) S-11: 36dp filled keys, no border, and the accent border only while the pad
      // owns the terminal.
      style={[styles.keyButton, passThrough && styles.keyButtonPassThrough]}
      textStyle={styles.keyText}
      accessibilityLabel={terminalKeyBarControlLabel(control)}
      accessibilityState={accessibilityState}
      testID={`terminal-key-${terminalKeyBarControlId(control)}`}
      onPress={handlePress}
    >
      {terminalKeyBarControlLabel(control)}
    </Button>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: { flexGrow: 1, flexShrink: 1 },
  // THOR(ux-v2) S-11: the pad sits on the screen's gutter rail, 8dp above the input box, with no
  // padding above it — the pair has to stay inside 176dp.
  keyBar: {
    flexShrink: 0,
    width: "100%",
    gap: theme.spacing[1.5],
    paddingHorizontal: THOR_BOTTOM.gutter,
    paddingBottom: theme.spacing[2],
  },
  keyBarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[1.5],
  },
  keyButton: {
    flex: 1,
    minWidth: 0,
    height: 36,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.surface2,
  },
  keyButtonPassThrough: {
    borderWidth: 2,
    borderColor: theme.colorScheme === "dark" ? theme.colors.accentBright : theme.colors.accent,
  },
  keyText: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.base,
    fontWeight: theme.fontWeight.medium,
  },
  // R1-12: the same bordered surface as the chat composer, one line tall, the return disc inside
  // its right edge. The screen-bottom gap comes from the dock's own padding.
  editorFrame: {
    height: EDITOR_FRAME_HEIGHT,
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
    marginHorizontal: THOR_BOTTOM.gutter,
    paddingLeft: theme.spacing[3],
    paddingRight: theme.spacing[0.5],
    backgroundColor: theme.colors.surface1,
    borderWidth: theme.borderWidth[1],
    borderColor: theme.colors.borderAccent,
    borderRadius: theme.borderRadius.lg,
  },
  editorText: {
    flex: 1,
    minWidth: 0,
    height: "100%",
    paddingVertical: 0,
    color: theme.colors.foreground,
    fontFamily: theme.fontFamily.mono,
    fontSize: theme.fontSize.content,
  },
  leading: {
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  // Read by the Gamepad2 glyph; the same colour as the border it marks.
  passThroughGlyph: {
    color: theme.colorScheme === "dark" ? theme.colors.accentBright : theme.colors.accent,
  },
  placeholderColor: {
    color: theme.colors.foregroundMuted,
  },
  enterButton: {
    width: EDITOR_DISC_SIZE,
    height: EDITOR_DISC_SIZE,
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.accent,
  },
  enterButtonDisabled: {
    opacity: theme.opacity[50],
  },
}));
