import type { Day, Minute } from "./types.ts";

const EIGHT = 8 * 60,
  SEVEN = 7 * 60,
  FIVE = 5 * 60,
  TEN_PM = 22 * 60;
const starts = (day: Day) =>
  day.things.filter((t) => t.state === "on" && t.end > day.minute).map((t) => t.start);

/**
 * When you can start to do something about a day. Mostly that is now. But people plan tomorrow the evening before,
 * and then it is an hour before the first thing of that day, at 8:00 at the latest.
 */
export const nowIn = (day: Day): Minute =>
  Math.max(day.minute, Math.min(EIGHT, ...starts(day).map((m) => m - 60)));

/** Nobody moves lunch into the night. The first thing of the day may be earlier than 7:00, and the last one later than 10 pm. */
export const earliestIn = (day: Day): Minute => Math.max(day.minute, Math.min(SEVEN, ...starts(day)));
export const latestIn = (day: Day): Minute => Math.max(TEN_PM, ...starts(day));

/** Nothing begins before this, not even bad news. */
export const nightEnds = (day: Day): Minute => Math.max(day.minute, Math.min(FIVE, nowIn(day)));
