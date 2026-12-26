import { troubles } from "../problems.ts";
import { promise } from "../promise.ts";
import type { Temper } from "../tempers.ts";
import { considerate } from "../their-day.ts";
import type { Day } from "../types.ts";
import { asAsked } from "../wishes/as-asked.ts";
import { granted } from "../wishes/possible.ts";
import { isAlike } from "./apart.ts";
import { candidates, seen } from "./candidates.ts";
import { trimmer } from "./needed.ts";
import { plan } from "./plan.ts";
import { replay } from "./pulls.ts";
import type { Plan } from "./pulls.ts";

/**
 * A whole plan that works and does what its name says, for whoever made one that does not. One that nobody in `all` has
 * comes first. Null when there is none: then the name can't be true today, and `promise` says why.
 */
export function trueWay(real: Day, temper: Temper, all: readonly Day[]): Plan | null {
  const [before, ...others] = granted(real, ...all) as [Day, ...Day[]];
  const isNew = (day: Day) => !others.some((other) => isAlike(before, day, other));
  let known: Plan | null = null;
  for (const way of trueWays(before, temper, isNew)) {
    const plan = asAsked(real, before, way);
    if (!plan || promise(temper.key, real, plan.day)) continue;
    if (isNew(way.day)) return plan;
    known ??= plan;
  }
  return known;
}

/** After so many days without one it is as good as certain that there is none. */
const MOST = 40;
/** The plan of the rules, and then the others they came across, what nobody has and what suits the temper first. */
function* trueWays(before: Day, temper: Temper, isNew: (day: Day) => boolean): Generator<Plan> {
  const isTrue = (day: Day) => !troubles(day, before).length && !promise(temper.key, before, day);
  const own = plan(before, temper.key),
    least = seen(before, own.day).more;
  if (isTrue(own.day)) yield own;
  const trim = trimmer(before);
  const found = candidates(before, considerate(before))
    // Nobody misses an exam only to have stayed at home.
    .filter(({ more }) => temper.keeps(more) && more.gaveUpBig <= least.gaveUpBig)
    .map(({ day, more }) => ({ day, isNew: isNew(day), cost: temper.weigh(more) }))
    .sort((a, b) => +b.isNew - +a.isNew || a.cost - b.cost)
    .slice(0, MOST);
  for (const { day } of found) {
    // The levers have the last word, also on whether it still works when they made it.
    const whole = replay(before, day);
    if (whole && isTrue(whole.day)) yield trim(whole, temper, (less) => isTrue(less.day));
  }
}
