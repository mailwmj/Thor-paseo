import { useCallback, useMemo, type ReactNode, type Ref } from "react";
import { View, type ViewProps } from "react-native";
import { Maximize2, Minimize2 } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { ComposerFullscreenBody, ComposerFullscreenFooter } from "@/composer/dock";
import { useComposerKeyboardScope } from "@/composer/keyboard-scope";
import { isWeb } from "@/constants/platform";
import {
  iconSizeFor,
  TOOLBAR_CONTROL_HEIGHT,
  TOOLBAR_CONTROL_SIZES,
  type ControlSizing,
} from "@/components/ui/control-geometry";
import { StyleSheet } from "react-native-unistyles";
import { useComposerFullscreenExit } from "./fullscreen-exit";
import { resolveGlyphRailOffset } from "./state";

function keepEditorFocused(event: import("react-native").PointerEvent) {
  if (isWeb) event.preventDefault();
}

/**
 * One tree for both layout modes. The editing surface keeps its position so the
 * mounted editor, its native buffer, selection, and focus survive every toggle;
 * only the chrome around it changes. Fullscreen shows exit top right and Send
 * bottom right, both on the rail the inline Send button uses; a send error sits
 * in the same footer as Send.
 */
export function ComposerInputPresentation({
  fullscreen,
  controlSizing,
  sendIconSize,
  surface,
  toolbar,
  send,
  error,
  onExit,
  inputWrapperRef,
  inputWrapperStyle,
  inputPointerEvents,
  attachmentSlot,
  inputLeading,
  /**
   * THOR(compact-actions): the lower screen's one-line dock — no attachment slot, no toolbar, and
   * the send disc as a row item inside the box rather than under it.
   */
  singleLine,
  /**
   * THOR(ux-v2 R-01): what the one-line dock ends in — the same disc the toolbar would show there.
   */
  singleLineTrailing,
  /** THOR(p2-32): what the one-line dock keeps ahead of that disc, where the toolbar row is gone. */
  singleLineLeading,
  showFullscreenButton,
  onEnter,
  overlay,
}: {
  fullscreen: boolean;
  /** The sizing the toolbar's stylesheet resolves to; see `resolveControlSizing`. */
  controlSizing: ControlSizing;
  sendIconSize: number;
  surface: ReactNode;
  toolbar: ReactNode;
  send: ReactNode;
  error: ReactNode;
  onExit: () => void;
  inputWrapperRef: Ref<View>;
  inputWrapperStyle: ViewProps["style"];
  inputPointerEvents: ViewProps["pointerEvents"];
  attachmentSlot: ReactNode;
  /** THOR(ux-v2) S-11: a glyph in front of the text column, inside the input box. */
  inputLeading: ReactNode;
  singleLine?: boolean;
  singleLineTrailing?: ReactNode;
  singleLineLeading?: ReactNode;
  showFullscreenButton: boolean;
  onEnter: () => void;
  overlay: ReactNode;
}) {
  const { t } = useTranslation();
  // A retained tab keeps its fullscreen editor mounted while hidden; the global exit
  // action (Escape, hardware back) belongs only to the pane the user is in.
  const { isActiveComposer } = useComposerKeyboardScope();
  const exitScopeRef = useComposerFullscreenExit(fullscreen && isActiveComposer, onExit);
  const glyphSize = iconSizeFor("md")[controlSizing];
  const railOffset = resolveGlyphRailOffset({
    controlSize: TOOLBAR_CONTROL_SIZES[controlSizing],
    sendIconSize,
    glyphIconSize: glyphSize,
  });
  const maximizeIcon = useCallback(
    (color: string) => <Maximize2 color={color} size={glyphSize} />,
    [glyphSize],
  );
  const minimizeIcon = useCallback(
    (color: string) => <Minimize2 color={color} size={glyphSize} />,
    [glyphSize],
  );
  // The toolbar row bleeds 6px past the input padding; the inline glyph sits on that edge.
  const enterStyle = useMemo(() => [styles.enterButton, { right: -6 + railOffset }], [railOffset]);
  const exitStyle = useMemo(() => [styles.iconButton, { marginRight: railOffset }], [railOffset]);
  return (
    <View
      ref={exitScopeRef}
      style={fullscreen ? styles.fullscreen : styles.inline}
      testID={fullscreen ? "composer-fullscreen" : undefined}
    >
      {fullscreen ? (
        <View style={styles.exitRow}>
          <Button
            variant="ghost"
            size="sm"
            accessibilityLabel={t("composer.input.exitFullscreen")}
            onPointerDown={keepEditorFocused}
            onPress={onExit}
            style={exitStyle}
            leftIcon={minimizeIcon}
            hitSlop={8}
          >
            {null}
          </Button>
        </View>
      ) : null}
      <ComposerFullscreenBody fullscreen={fullscreen}>
        <View
          ref={inputWrapperRef}
          style={fullscreen ? styles.fullscreenInputWrapper : inputWrapperStyle}
          pointerEvents={inputPointerEvents}
        >
          {fullscreen || singleLine ? null : attachmentSlot}
          <View
            style={
              fullscreen
                ? styles.fullscreenTextSurface
                : [
                    styles.inlineTextSurface,
                    singleLine && styles.singleLineTextSurface,
                    inputLeading != null && styles.inlineTextSurfaceLeading,
                  ]
            }
          >
            {/*
              THOR(ux-v2) S-11: the glyph is drawn over the input's own left padding; the text column
              keeps its right edge, so only callers that pass one see any difference.
            */}
            {inputLeading != null ? (
              <View style={styles.inlineLeading} pointerEvents="none">
                {inputLeading}
              </View>
            ) : null}
            {surface}
            {showFullscreenButton && !fullscreen ? (
              <Button
                variant="ghost"
                size="sm"
                accessibilityLabel={t("composer.input.fullscreen")}
                leftIcon={maximizeIcon}
                onPointerDown={keepEditorFocused}
                onPress={onEnter}
                style={enterStyle}
                hitSlop={8}
              >
                {null}
              </Button>
            ) : null}
          </View>
          {/* THOR(compact-actions, ux-v2 R-01): the one-line dock keeps its trailing disc inside
              the box, and THOR(p2-32) whatever the toolbar row would have put ahead of it. */}
          {singleLine && !fullscreen ? (
            <>
              {singleLineLeading}
              {singleLineTrailing ?? send}
            </>
          ) : null}
          {fullscreen || singleLine ? null : toolbar}
        </View>
      </ComposerFullscreenBody>
      {fullscreen ? (
        <ComposerFullscreenFooter style={styles.footer}>
          {error}
          <View style={styles.sendRow}>{send}</View>
        </ComposerFullscreenFooter>
      ) : null}
      {overlay}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  inline: { flexShrink: 1, position: "relative" },
  inlineTextSurface: { flexShrink: 1, position: "relative" },
  // THOR(compact-actions): in the one-line row the text column takes what the disc leaves.
  singleLineTextSurface: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  // THOR(ux-v2) S-11: room for the 18dp pass-through glyph plus 8dp before the text column.
  inlineTextSurfaceLeading: { paddingLeft: 26 },
  inlineLeading: { position: "absolute", left: 0, top: 0 },
  iconButton: {
    width: TOOLBAR_CONTROL_HEIGHT,
    height: TOOLBAR_CONTROL_HEIGHT,
    padding: 0,
    borderWidth: 0,
    borderRadius: theme.borderRadius.full,
  },
  enterButton: {
    position: "absolute",
    top: 0,
    width: TOOLBAR_CONTROL_HEIGHT,
    height: TOOLBAR_CONTROL_HEIGHT,
    padding: 0,
    borderWidth: 0,
    borderRadius: theme.borderRadius.full,
  },
  fullscreen: {
    flex: 1,
    backgroundColor: theme.colors.surface1,
    padding: theme.spacing[4],
    gap: theme.spacing[3],
  },
  fullscreenInputWrapper: { flex: 1, minHeight: 0 },
  fullscreenTextSurface: { flex: 1, minHeight: 0 },
  exitRow: { alignItems: "flex-end", flexShrink: 0 },
  // The send error rides the keyboard with Send; below the body it would sit behind it.
  footer: { flexShrink: 0, gap: theme.spacing[3] },
  sendRow: { alignItems: "flex-end" },
}));
