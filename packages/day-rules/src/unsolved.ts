import { problems } from "./problems.ts";
import { RIDE } from "./read/sounds.ts";
import type { Day, Shock, Trouble } from "./types.ts";

const SMALL = new Set(
  "the and you your yours for has have had was were are not but with this that from today now just".split(
    " ",
  ),
);
const wordsOf = (said: string) =>
  new Set(
    (
      said
        .toLowerCase()
        .replace(/[’']\w+/g, "")
        .match(/[\p{L}\d]{3,}/gu) ?? []
    ).filter((word) => !SMALL.has(word)),
  );
/** Most of what they said comes back in it. A model puts it in other words than the rules do. */
export function isAbout(said: string, answer: string): boolean {
  const all = [...wordsOf(said)],
    there = wordsOf(answer);
  return all.length > 0 && all.filter((word) => there.has(word)).length * 2 >= all.length;
}

/**
 * Whether what they said has changed anything in the day, whoever read it. "Your car died and the laptop is at the office"
 * names two troubles and is why the car is gone, so news that is about one of the `others` says nothing about this one.
 */
export const hasActed = (said: string, shock: Shock | null, others: string[] = []): boolean =>
  !!shock &&
  [shock.says, ...shock.blocks.map(({ why }) => why), ...shock.stuck.map(({ why }) => why)].some(
    (why) => isAbout(said, why) && !others.some((other) => isAbout(other, why)),
  );

/** What they told us went wrong and this day does nothing about, in their own words: nobody could, or it still breaks something. */
export function unsolved(day: Day, before: Day = day): string[] {
  if (!day.troubles?.length) return [];
  const left = problems(day, before);
  const isOpen = ({ says, acts }: Trouble) =>
    !acts ||
    left.some((one) => isAbout(says, one.says) || (one.kind === "travel" && RIDE.test(says.toLowerCase())));
  return day.troubles.filter(isOpen).map(({ says }) => says);
}
