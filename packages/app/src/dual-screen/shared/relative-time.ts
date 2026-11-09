import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { subscribeToRelativeTimeTick, type TickResolution } from "@/utils/relative-time-ticker";
import type { RelativeTimeResolution } from "@/utils/time";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
/** Past a week the elapsed count stops meaning anything; the date itself is more use. */
const ABSOLUTE_AFTER_MS = 7 * DAY_MS;

export type ThorAge =
  | { kind: "now" }
  | { kind: "elapsed"; unit: "minute" | "hour" | "day"; value: number }
  | { kind: "absolute"; date: Date };

/**
 * How long ago something was, before it is worded (UX-v2 cards S-01/S-02/S-03/S-08).
 *
 * The upstream `describeTimeAgo` bakes in English ("5m ago", "just now"). The lower screen shows
 * this text inside sentences the cards spell out in Chinese ("· 15 分钟前"), so the wording has to
 * come from the translation resources; the thresholds stay the same as upstream so the two screens
 * never disagree about what counts as "today".
 */
export function describeThorAge(
  date: Date,
  now: Date = new Date(),
): {
  age: ThorAge;
  resolution: RelativeTimeResolution;
} {
  const elapsedMs = now.getTime() - date.getTime();
  if (elapsedMs < MINUTE_MS) return { age: { kind: "now" }, resolution: "minute" };
  if (elapsedMs < HOUR_MS) {
    return {
      age: { kind: "elapsed", unit: "minute", value: Math.floor(elapsedMs / MINUTE_MS) },
      resolution: "minute",
    };
  }
  if (elapsedMs < DAY_MS) {
    return {
      age: { kind: "elapsed", unit: "hour", value: Math.floor(elapsedMs / HOUR_MS) },
      resolution: "hour",
    };
  }
  if (elapsedMs < ABSOLUTE_AFTER_MS) {
    return {
      age: { kind: "elapsed", unit: "day", value: Math.floor(elapsedMs / DAY_MS) },
      resolution: "day",
    };
  }
  return { age: { kind: "absolute", date }, resolution: "static" };
}

/** The localized label for `describeThorAge`, without keeping it current. */
export function formatThorTimeAgo(
  date: Date,
  t: (key: string, options?: Record<string, unknown>) => string,
  now: Date = new Date(),
): string {
  const { age } = describeThorAge(date, now);
  if (age.kind === "now") return t("console.time.now");
  if (age.kind === "absolute") {
    // A date past a week is read as a date, in the device's own formatting.
    return age.date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }
  const keys = {
    minute: "console.time.minutesAgo",
    hour: "console.time.hoursAgo",
    day: "console.time.daysAgo",
  } as const;
  return t(keys[age.unit], { count: age.value });
}

/**
 * A localized relative timestamp that keeps itself current.
 *
 * The tier is chosen once, from how old the instant is when the row mounts: the labels of a fresh
 * timestamp move at minute resolution and an old one's at hour or day resolution, so waking at the
 * slower rate can never leave the text stale by more than the unit it is counting.
 */
export function useThorTimeAgo(date: Date | null): string {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => Date.now());
  const time = date === null ? null : date.getTime();

  useEffect(() => {
    if (time === null) return undefined;
    const { resolution } = describeThorAge(new Date(time));
    if (resolution === "static") return undefined;
    return subscribeToRelativeTimeTick(resolution as TickResolution, () => setNow(Date.now()));
  }, [time]);

  if (!date) return "";
  return formatThorTimeAgo(date, t, new Date(now));
}
