import type { ReactElement } from "react";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";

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

export function KeyHint({
  letter,
  tone = "default",
}: {
  letter: ThorKeyHintLetter;
  /** `onAccent` on the one filled button of an action bar, whose foreground is `accentForeground`. */
  tone?: ThorKeyHintTone;
}): ReactElement {
  const toneStyle = tone === "onAccent" ? styles.onAccent : styles.default;
  return (
    <View style={[styles.disc, toneStyle]} testID={`key-hint-${letter}`}>
      <Text style={[styles.letter, toneStyle]} numberOfLines={1}>
        {letter}
      </Text>
    </View>
  );
}

const DISC_SIZE = 18;
const STROKE_WIDTH = 1.5;

const styles = StyleSheet.create((theme) => ({
  disc: {
    width: DISC_SIZE,
    height: DISC_SIZE,
    borderRadius: theme.borderRadius.full,
    // The stroke carries the tone; the fill stays clear so the letter has the button's own ground.
    borderWidth: STROKE_WIDTH,
    alignItems: "center",
    justifyContent: "center",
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
