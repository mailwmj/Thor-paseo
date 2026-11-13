/**
 * THOR(p2-33): what a stick reading means in deflection terms — at rest, scrolling, or flicked.
 *
 * The pad reports raw axes and nothing else, so every threshold the pad's inputs need lives here,
 * in one place: the deadzone the scroll and the flick share, and the two numbers that decide a
 * flick. They are the card's starting values, to be tuned against `thor-results/P2-30/pad-raw.md`
 * once the device has reported them; until then `keys-before.txt` is what the deadzone is sized
 * against.
 *
 * A stick is signed the way a thumb is: **+1 on `x` is pushed right, +1 on `y` is pushed down**.
 */

/** One reading of one stick, in `[-1, 1]` per axis. */
export interface StickDeflection {
  x: number;
  y: number;
}

/**
 * Below this a reading is noise. A resting stick reads a few hundredths, and clicking L3 jitters
 * `AXIS_Y` to about −0.30 on this pad (`thor-results/P2-30/keys-before.txt`), so the deadzone sits
 * above that jitter: a stick click must not scroll the upper screen or count as a flick.
 */
export const THOR_STICK_DEADZONE = 0.35;

/** How far sideways a flick has to go. Well past the deadzone, so a resting thumb never flicks. */
export const THOR_STICK_FLICK_THRESHOLD = 0.7;

/**
 * A flick is sideways. The horizontal push has to be at least this many times the vertical one, or
 * a diagonal push would switch a tab while the thumb was really scrolling.
 */
export const THOR_STICK_FLICK_RATIO = 2;

/** Whether the stick is back at rest — which is what arms the next flick. */
export function isStickAtRest(reading: StickDeflection): boolean {
  if (!Number.isFinite(reading.x) || !Number.isFinite(reading.y)) return false;
  return Math.abs(reading.x) <= THOR_STICK_DEADZONE && Math.abs(reading.y) <= THOR_STICK_DEADZONE;
}

/**
 * The flick this reading is: +1 for a push to the right, −1 to the left, `null` for anything else.
 *
 * Three things have to hold at once. It has to be past [THOR_STICK_FLICK_THRESHOLD] — a bare
 * threshold is not a flick. It has to be sideways by [THOR_STICK_FLICK_RATIO]. And the vertical axis
 * has to be inside the deadzone, because a reading the scroll is already using is a thumb pushing
 * the content, not one asking for another tab.
 *
 * Whether the stick has come back since the last flick is the caller's latch, not this function's:
 * see [readStickFlick].
 */
export function stickFlickDirection(reading: StickDeflection): 1 | -1 | null {
  if (!Number.isFinite(reading.x) || !Number.isFinite(reading.y)) return null;
  const horizontal = Math.abs(reading.x);
  const vertical = Math.abs(reading.y);
  if (horizontal <= THOR_STICK_FLICK_THRESHOLD) return null;
  if (vertical > THOR_STICK_DEADZONE) return null;
  if (horizontal < THOR_STICK_FLICK_RATIO * vertical) return null;
  return reading.x > 0 ? 1 : -1;
}

/** What one reading does to the latch, and the flick it fired (if any). */
export interface StickFlick {
  direction: 1 | -1 | null;
  /** Whether the next flick will count. True again once the stick is back at rest. */
  armed: boolean;
}

/**
 * The latch: one flick per push.
 *
 * A held stick keeps publishing its deflection, so without this a single push to the right would
 * step through every tab. The stick has to come back inside the deadzone before the next flick
 * counts, which is also what the resting (0, 0) reading native publishes on release does.
 */
export function readStickFlick(armed: boolean, reading: StickDeflection): StickFlick {
  if (isStickAtRest(reading)) return { direction: null, armed: true };
  if (!armed) return { direction: null, armed: false };
  const direction = stickFlickDirection(reading);
  if (direction === null) return { direction: null, armed: true };
  return { direction, armed: false };
}
