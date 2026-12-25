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
