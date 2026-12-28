import { cameFrom } from "../parts.ts";
import type { Day, Thing } from "../types.ts";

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

/** Lunch at two or at half past two is the same lunch. A person only notices another part of the day. */
const NOTICED = 90;
/** What became of each thing, in the order of the day before. */
export const partsOf = (before: Day, after: Day): Thing[][] =>
  before.things.map((was) =>
    after.things.filter((t) => cameFrom(before, t) === was).sort((x, y) => x.start - y.start),
  );

/** The same people do the same things at the same places, at about the same time: one plan to whoever lives it. */
export const isAlike = (before: Day, a: Day, b: Day): boolean =>
  areAlike(partsOf(before, a), partsOf(before, b));
export const areAlike = (a: Thing[][], b: Thing[][]): boolean =>
  a.every((mine, i) => {
    const theirs = b[i]!;
    return mine.length === theirs.length && mine.every((part, n) => isSamePart(part, theirs[n]!));
  });
const isSamePart = (a: Thing, b: Thing) =>
  a === b ||
  (a.state === b.state &&
    (a.state !== "on" ||
      (a.doer === b.doer &&
        a.where === b.where &&
        a.ride === b.ride &&
        Math.abs(a.start - b.start) < NOTICED &&
        Math.abs(a.end - b.end) < NOTICED)));

/** Ten minutes more or less are no change to anybody. */
const MOVED = 30;
const isTouched = (was: Thing | undefined, now: Thing) =>
  !was ||
  was.state !== now.state ||
  was.doer !== now.doer ||
  was.where !== now.where ||
  was.ride !== now.ride ||
  Math.abs(was.start - now.start) >= MOVED ||
  Math.abs(was.end - now.end) >= MOVED;
const touched = (before: Day, after: Day): string =>
  after.things
    .filter((now) =>
      isTouched(
        before.things.find(({ key }) => key === now.key),
        now,
      ),
    )
    .map(({ key }) => key)
    .sort()
    .join("\n");

/** One way out: the day looks alike, and it is made of the same changes. Whoever moves lunch too asks somebody else for something else. */
export const isSameWay = (before: Day, a: Day, b: Day): boolean =>
  isAlike(before, a, b) && touched(before, a) === touched(before, b);
