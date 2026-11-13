/**
 * THOR(right-stick): what a stick reading means for the upper screen — how fast, and which way, it
 * scrolls (P2-UX §4, card P2-14).
 *
 * Native publishes one stick reading at a time; this file turns a reading into dp of content scroll
 * and nothing else. No store, no timer, no React: `upper-scroll.ts` asks for one step per frame of
 * a held stick and hands it to whichever upper-screen surface has attached itself.
 *
 * P2-33 gives the upper screen to the left stick, and the arithmetic is the same one: the stick is
 * signed the way a thumb is — **+1 is the stick pushed down, towards the user** — and the scroll
 * follows the same direction the thumb pushes, so +1 scrolls towards newer content. If the vendor
 * axis runs the other way, native negates it before publishing (see `GamepadStickEvent.axisY`).
 */
import { THOR_STICK_DEADZONE } from "./stick-deflection";

/**
 * Below this deflection the axis is noise. A resting stick on a real pad reads a few hundredths, and
 * one dp of creep per frame would walk the upper screen away from where the user left it. Sized
 * against the jitter an L3 click makes; the value and its reasoning live in `stick-deflection.ts`.
 */

/**
 * dp per second at full deflection — the ceiling the linear ramp reaches. Fast enough to cross a
 * conversation turn in about a second, slow enough that a small push still lands on a line.
 */
export const THOR_STICK_MAX_DP_PER_SECOND = 900;

/** Whether the stick is deflected far enough to scroll. Outside `[-1, 1]` counts as full push. */
export function isStickScrollable(axisY: number): boolean {
  return Number.isFinite(axisY) && Math.abs(axisY) > THOR_STICK_DEADZONE;
}

/**
 * dp of scroll for `axisY` held for `elapsedMs`, positive towards newer content.
 *
 * Speed rises linearly with the deflection, from zero at the deadzone edge to
 * `THOR_STICK_MAX_DP_PER_SECOND` at full push: speed starts where the user pushed past the
 * deadzone, so the smallest useful push does not lurch, and it never gets faster than the ceiling.
 * A reading inside the deadzone, a reading that is not a number, or no elapsed time at all is 0 —
 * "the stick is at rest, the screen does not move".
 */
export function stickScrollStep(axisY: number, elapsedMs: number): number {
  if (!isStickScrollable(axisY)) return 0;
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0;
  const deflection = Math.min(1, Math.abs(axisY));
  const ramp = (deflection - THOR_STICK_DEADZONE) / (1 - THOR_STICK_DEADZONE);
  const speed = Math.sign(axisY) * ramp * THOR_STICK_MAX_DP_PER_SECOND;
  return (speed * elapsedMs) / 1000;
}
