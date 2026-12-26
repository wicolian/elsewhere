import type { Day } from "../types.ts";
import { clock } from "../words.ts";
import { flat } from "./text.ts";
import { timesIn } from "./times.ts";

const HALF_A_DAY = 12 * 60;

/** "Dentist at 3" about a day where nothing starts at 3: that hour, as it would be said. null when it is there, or none was asked for. */
export function hourNotIn(day: Day, text: string): string | null {
  const [time, more] = timesIn(flat(text));
  if (!time || more || time.role !== "at") return null;
  const { minute, sure } = time.start;
  const all = sure || minute >= HALF_A_DAY ? [minute] : [minute + HALF_A_DAY, minute];
  const words = flat(text).split(/\W+/);
  const named = day.things.filter(({ title }) =>
    flat(title)
      .split(/\W+/)
      .some((word) => word.length > 3 && words.includes(word)),
  );
  // The dentist is not there at 3 because the pick-up is.
  const things = named.length ? named : day.things;
  if (things.some(({ state, start }) => state === "on" && all.includes(start))) return null;
  // Nobody means three at night.
  return clock(sure || minute >= 7 * 60 ? minute : minute + HALF_A_DAY);
}
