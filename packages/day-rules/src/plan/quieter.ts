import { letters } from "../letters.ts";
import { troubles } from "../problems.ts";
import { TEMPERS } from "../tempers.ts";
import { considerate } from "../their-day.ts";
import type { Day } from "../types.ts";
import { asAsked, isAsAsked } from "../wishes/as-asked.ts";
import { granted } from "../wishes/possible.ts";
import { isAlike } from "./apart.ts";
import { candidates, seen } from "./candidates.ts";
import type { Found } from "./candidates.ts";
import { trimmer } from "./needed.ts";
import { replay } from "./pulls.ts";
import type { Plan } from "./pulls.ts";

const quiet = TEMPERS.find(({ key }) => key === "quiet")!;

/**
 * "Tell the fewest people" is only true next to the other plans. When one of them that works needs fewer messages than `mine`,
 * this is a plan that needs no more than that one. Null when `mine` is true to its name already.
 */
export function quieter(real: Day, mine: Day, all: readonly Day[]): Plan | null {
  const others = all.filter((day) => isAsAsked(real, day)),
    count = (day: Day) => letters(real, day).length,
    least = Math.min(...others.map(count));
  if (count(mine) <= least) return null;
  const [before, ...known] = granted(real, ...others) as [Day, ...Day[]];
  const isOld = (day: Day) => +known.some((other) => isAlike(before, day, other));
  for (const way of quietWays(before, candidates(before, considerate(before)), known, least, isOld)) {
    const plan = asAsked(real, before, way);
    if (plan && count(plan.day) <= least) return plan;
  }
  return null;
}

/**
 * Plans with at most `most` messages, the best one first. `closeness` says how much a day is like what the others have: the
 * least comes first. When nothing else is that quiet, it is the plan one of `others` made. With `staysApart` a plan may hold
 * a change that is only there to make it different.
 */
export function* quietWays(
  before: Day,
  found: readonly Found[],
  others: readonly Day[],
  most: number,
  closeness: (day: Day) => number,
  staysApart = true,
): Generator<Plan> {
  const trim = trimmer(before);
  const order = [...found, ...others.map((day) => seen(before, day))]
    .filter(({ more }) => !more.problems && messages(more) <= most)
    .map(({ day, more }) => ({ day, close: closeness(day), cost: quiet.weigh(more) }))
    .sort((a, b) => a.close - b.close || a.cost - b.cost);
  for (const { day, close } of order) {
    const whole = replay(before, day);
    if (!whole || troubles(whole.day, before).length) continue;
    const least = trim(
      whole,
      quiet,
      (less) =>
        messages(seen(before, less.day).more) <= most && (!staysApart || closeness(less.day) <= close),
    );
    if (messages(seen(before, least.day).more) <= most) yield least;
  }
}

/** One letter for everybody you ask or tell something. */
export const messages = ({ asks, tells }: Found["more"]) => asks.length + tells.length;
