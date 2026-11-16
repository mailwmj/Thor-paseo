import { useMemo, type ReactElement } from "react";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";

import type { ThorKeyId } from "../keys/key-table";
import {
  physicalKeyForAction,
  physicalKeyForLogical,
  type PadActionId,
} from "../keys/pad-bindings";
import { usePadBindings } from "../keys/pad-binding-store";
import { formatPadKeyLabel } from "./pad-key-label";
import { thorBottomType } from "./thor-ui";

/**
 * THOR(ux-v2): the letter on a gamepad face button, printed on the button it triggers (card T-05).
 *
 * The card's buttons carry Ⓐ and Ⓑ instead of an explanatory sentence, and they are placed the way
 * the pad is: Ⓑ on the left, Ⓐ on the right. The glyph is monochrome on purpose — the pad's A is
 * red, and a red ring on "allow" would read as a warning.
 *
 * Pass it straight to `Button`'s `leftIcon`, which accepts an element:
 * `<Button leftIcon={<KeyHint letter="A" tone="onAccent" />}>下一步</Button>`. The button's own gap
 * (8dp) is the only spacing it takes; an icon inside a button cannot set it from here.
 */
export type ThorKeyHintLetter = "A" | "B" | "X" | "Y";

export type ThorKeyHintTone = "default" | "onAccent";

export type KeyHintProps =
  | {
      letter: ThorKeyHintLetter;
      action?: never;
      /** `onAccent` on the one filled button of an action bar, whose foreground is `accentForeground`. */
      tone?: ThorKeyHintTone;
    }
  | {
      action: PadActionId;
      letter?: never;
      /** `onAccent` on the one filled button of an action bar, whose foreground is `accentForeground`. */
      tone?: ThorKeyHintTone;
    };

const LETTER_TO_THOR_KEY: Record<ThorKeyHintLetter, ThorKeyId> = {
  A: "a",
  B: "b",
  X: "x",
  Y: "y",
};

export function KeyHint(props: KeyHintProps): ReactElement {
  const { tone = "default" } = props;
  const bindings = usePadBindings();
  const physicalKey =
    props.action !== undefined
      ? physicalKeyForAction(bindings, props.action)
      : physicalKeyForLogical(bindings, LETTER_TO_THOR_KEY[props.letter]);
  const displayLabel = formatPadKeyLabel(physicalKey);
  const isWide = displayLabel.length > 1;
  const toneStyle = tone === "onAccent" ? styles.onAccent : styles.default;
  const discStyle = useMemo(
    () => [styles.disc, isWide ? styles.wideDisc : styles.compactDisc, toneStyle],
    [isWide, toneStyle],
  );
  const letterStyle = useMemo(() => [styles.letter, toneStyle], [toneStyle]);
  const hintId = props.action ?? props.letter;

  return (
    <View style={discStyle} testID={`key-hint-${hintId}`}>
      <Text style={letterStyle} numberOfLines={1}>
        {displayLabel}
      </Text>
    </View>
  );
}

const DISC_SIZE = 18;
const STROKE_WIDTH = 1.5;

const styles = StyleSheet.create((theme) => ({
  disc: {
    height: DISC_SIZE,
    borderRadius: theme.borderRadius.full,
    // The stroke carries the tone; the fill stays clear so the letter has the button's own ground.
    borderWidth: STROKE_WIDTH,
    alignItems: "center",
    justifyContent: "center",
  },
  compactDisc: {
    width: DISC_SIZE,
  },
  wideDisc: {
    minWidth: DISC_SIZE,
    paddingHorizontal: theme.spacing[1],
  },
  letter: {
    fontSize: theme.fontSize[thorBottomType.label],
    fontWeight: theme.fontWeight.medium,
    // The circle is 18dp because an 18dp box is what the disc draws; the letter must not pad it.
    lineHeight: DISC_SIZE - STROKE_WIDTH * 2,
    includeFontPadding: false,
    textAlign: "center",
  },
  default: {
    borderColor: theme.colors.foregroundMuted,
    color: theme.colors.foregroundMuted,
  },
  onAccent: {
    borderColor: theme.colors.accentForeground,
    color: theme.colors.accentForeground,
  },
}));
