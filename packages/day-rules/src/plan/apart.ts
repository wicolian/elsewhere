import { cameFrom } from "../parts.ts";
import type { Day } from "../types.ts";

/** How each thing of the day ends up, in the order of the day before. */
export function endings(before: Day, after: Day): string[] {
  return before.things.map((was) =>
    after.things
      .filter((t) => cameFrom(before, t) === was)
      .map((t) => (t.state === "on" ? `${t.start} ${t.doer} ${t.where}` : "not today"))
      .sort()
      .join(),
  );
}

/** Two plans are different when at least this many things end in another way. */
const DIFFERENT = 2;
const differ = (a: string[], b: string[]) => a.reduce((sum, end, i) => sum + (end === b[i] ? 0 : 1), 0);
export const looksAlike = (ends: string[], others: string[][]) =>
  others.some((other) => differ(ends, other) < DIFFERENT);

/** What it costs a plan to look like another one. On a day with room that is the last thing to do. Without room two plans may agree, when anything else is silly. */
export function apart(a: string[], b: string[], isRoomy: boolean): number {
  const many = differ(a, b);
  if (isRoomy) return [2000, 500, 1.5][many] ?? 0;
  return many ? 0 : 6;
}

/** Two plans that only differ by less than this are one plan to whoever lives it. */
const NOTICED = 60;
/** The same people do the same things at the same places, at about the same time. */
export function isAlike(before: Day, a: Day, b: Day): boolean {
  const partsOf = (day: Day, key: string) =>
    day.things
      .filter((t) => t.key === key || cameFrom(before, t)?.key === key)
      .sort((x, y) => x.start - y.start);
  return before.things.every((was) => {
    const mine = partsOf(a, was.key),
      theirs = partsOf(b, was.key);
    return (
      mine.length === theirs.length &&
      mine.every((t, i) => {
        const other = theirs[i]!;
        if (t.state !== other.state) return false;
        if (t.state !== "on") return true;
        return (
          t.doer === other.doer &&
          t.where === other.where &&
          Math.abs(t.start - other.start) < NOTICED &&
          Math.abs(t.end - other.end) < NOTICED
        );
      })
    );
  });
}
