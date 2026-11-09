// THOR(terminal-pass-through): the lower input area when the upper screen shows a terminal. The
// typed line and the special keys go to that terminal instead of an agent (P2-UX §5 flow 5).
import { useCallback, useMemo, useReducer, useRef, useState } from "react";
import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { Button } from "@/components/ui/button";
import { Composer } from "@/composer";
import type { ComposerEditingSession } from "@/composer/editing-session";
import type { ComposerTextSource } from "@/composer/text-source";
import type { MessagePayload, TextReplacement } from "@/composer/types";
import type { UserComposerAttachment } from "@/attachments/types";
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

const noop = () => {};
const noAttachments: UserComposerAttachment[] = [];
const INITIAL_TEXT_REPLACEMENT: TextReplacement = { kind: "initial", key: "terminal", text: "" };

export interface TerminalComposerProps {
  serverId: string;
  terminalId: string;
  /** Keys this tab's editing session; a terminal tab, never an agent. */
  tabId: string;
  session: ComposerEditingSession;
  compact: boolean;
  surfaceHeight?: number;
}

export function TerminalComposer({
  serverId,
  terminalId,
  tabId,
  session,
  compact,
  surfaceHeight,
}: TerminalComposerProps) {
  const targetRef = useRef({ serverId, terminalId });
  targetRef.current = { serverId, terminalId };
  const listeners = useRef(new Set<() => void>());
  const textRef = useRef("");
  const keyBarRef = useRef(IDLE_TERMINAL_KEY_BAR_STATE);
  const [ctrlActive, setCtrlActive] = useState(false);
  const [textReplacement, setTextReplacement] = useState(INITIAL_TEXT_REPLACEMENT);
  const replacementSeq = useRef(0);
  const [, commit] = useReducer((revision: number) => revision + 1, 0);
  const textSource = useMemo<ComposerTextSource>(
    () => ({
      getSnapshot: () => textRef.current,
      subscribe: (listener) => {
        listeners.current.add(listener);
        return () => {
          listeners.current.delete(listener);
        };
      },
    }),
    [],
  );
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
        replacementSeq.current += 1;
        setTextReplacement({
          kind: "replace",
          key: `terminal-chord-${replacementSeq.current}`,
          text: current,
        });
        return;
      }
    }
    if (current === next) return;
    textRef.current = next;
    for (const listener of listeners.current) listener();
    commit();
  }, []);

  const pressControl = useCallback((control: TerminalKeyBarControl) => {
    const result = pressTerminalKeyBarControl(keyBarRef.current, control);
    keyBarRef.current = result.state;
    setCtrlActive(result.state.ctrl);
    if (result.input) terminalSurfaceInput.sendKey(targetRef.current, result.input);
  }, []);

  // P2-UX §4: the pad reaches this terminal through the one gamepad subscriber in
  // `dual-screen/keys` (P2-13b). A second subscriber here would act on the same press twice.

  // The submit path clears the editor before it hands the line over, so the line comes from the
  // payload: reading `textRef` here would find it already empty.
  const submitLine = useCallback(async (payload: MessagePayload) => {
    const line = payload.text;
    if (line.length === 0) return;
    terminalSurfaceInput.sendText(targetRef.current, line);
    terminalSurfaceInput.sendKey(targetRef.current, TERMINAL_ENTER_INPUT);
  }, []);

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
                onPress={pressControl}
              />
            ))}
          </View>
        ))}
      </View>
      <Composer
        inputMode="terminal"
        agentId={tabId}
        serverId={serverId}
        isPaneFocused
        isBottomSurface
        isCompactLayout={compact}
        surfaceHeight={surfaceHeight}
        editingSession={session}
        onSubmitMessage={submitLine}
        textSource={textSource}
        onChangeText={writeText}
        textReplacement={textReplacement}
        attachments={noAttachments}
        onChangeAttachments={noop}
        cwd=""
        clearDraft={noop}
        submitIcon="return"
      />
    </View>
  );
}

/** One key of the bar. Six share a row, so each takes a sixth of it. */
function TerminalKeyButton({
  control,
  active,
  onPress,
}: {
  control: TerminalKeyBarControl;
  active: boolean;
  onPress: (control: TerminalKeyBarControl) => void;
}) {
  const handlePress = useCallback(() => onPress(control), [control, onPress]);
  const accessibilityState = useMemo(() => ({ selected: active }), [active]);
  return (
    <Button
      variant="outline"
      // THOR(terminal-composer): two rows of touch-sized keys plus the line editor do not fit above
      // the keyboard, so the pad uses the design system's tight-chrome size.
      size="sm"
      style={styles.keyButton}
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
  keyBar: {
    flexShrink: 0,
    width: "100%",
    gap: theme.spacing[1],
    paddingHorizontal: theme.spacing[2],
    paddingTop: theme.spacing[2],
  },
  keyBarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[1],
  },
  keyButton: { flex: 1, minWidth: 0 },
}));
