const HOUR = 3_600_000;

/**
 * The date of a day, as its owner calls it. We only know the moment their day began. That moment is midnight where they
 * are, which gives their clock away. (Half past ten and later on the world's clock means east of it, so Auckland and not
 * Midway.)
 */
export function dateOf(midnight: number): string {
  const late = ((midnight % (24 * HOUR)) + 24 * HOUR) % (24 * HOUR);
  const there = midnight + (late > 10.5 * HOUR ? 24 * HOUR - late : -late);
  return new Intl.DateTimeFormat("en", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(there);
}

/** When the day began that is `later` days from today, on this device. */
export function midnightOf(later: number): number {
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  day.setDate(day.getDate() + later);
  return day.getTime();
}

const LATELY = new Intl.RelativeTimeFormat("en");

/** "just now", "2 minutes ago", "3 hours ago". This device may be a little behind the server, and nothing is in the future. */
export function ago(then: number, now: number): string {
  const minutes = Math.floor((now - then) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return LATELY.format(-minutes, "minute");
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? LATELY.format(-hours, "hour") : LATELY.format(-Math.floor(hours / 24), "day");
}
