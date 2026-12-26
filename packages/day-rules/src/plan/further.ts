import { inThing, isAhead, troubles } from "../problems.ts";
import { promise } from "../promise.ts";
import type { Temper } from "../tempers.ts";
import { considerate, withoutCallers } from "../their-day.ts";
import type { Day, Thing } from "../types.ts";
import { asAsked } from "../wishes/as-asked.ts";
import { granted } from "../wishes/possible.ts";
import { isAlike } from "./apart.ts";
import { candidates, on, seen } from "./candidates.ts";
import type { Found } from "./candidates.ts";
import { withYourPeople } from "./keeping.ts";
import { isWorthIt, trimmer } from "./needed.ts";
import { plan } from "./plan.ts";
import { replay } from "./pulls.ts";
import type { Plan } from "./pulls.ts";

/** Fewer minutes than this and nobody notices that the plan does more of what its name says. */
const CLEARLY = 15;
/**
 * When little is broken there is one short way to repair it, and everybody finds it. Then a planner goes further with what
 * its name says: Jo takes the afternoon as well, or the dinner that was put off is back on. Null when it can't, and then
 * two planners agree. No plan is made that is only different. `all` is what the others made of this day.
 */
export function further(real: Day, temper: Temper, all: readonly Day[]): Plan | null {
  const [before, ...others] = granted(real, ...all) as [Day, ...Day[]];
  return asAsked(real, before, goFurther(before, temper, others));
}

function goFurther(before: Day, temper: Temper, others: readonly Day[]): Plan | null {
  const isNew = (day: Day) => !others.some((other) => isAlike(before, day, other));
  const own = plan(before, temper.key);
  if (!own.pulls.length || troubles(own.day, before).length) return null;
  if (isNew(own.day)) return own;
  const least = seen(before, own.day),
    did = doing(before, least, temper),
    fails = promise(temper.key, before, own.day) !== null;
  const goesFurther = (one: Found) =>
    one.more.gaveUpBig <= least.more.gaveUpBig &&
    isWorthIt(one.more, least.more, temper) &&
    doing(before, one, temper) - did >= CLEARLY;
  const trim = trimmer(before);
  // Nobody is asked for a favour on their own birthday, unless asking is what the plan is about and there is nobody else.
  const kind = considerate(before),
    all = withoutCallers(before);
  for (const asking of temper.key === "ask" && kind !== all ? [kind, all] : [kind]) {
    const found = candidates(before, asking)
      .filter((one) => goesFurther(one) && isNew(one.day))
      .map(({ day, more }) => ({ day, cost: temper.weigh(more) }))
      .sort((a, b) => a.cost - b.cost);
    for (const { day } of found) {
      // The levers have the last word, also on whether it still works when they made it.
      const whole = replay(before, day);
      if (!whole || troubles(whole.day, before).length) continue;
      const way = trim(whole, temper, (less) => goesFurther(seen(before, less.day)));
      if (isNew(way.day) && (fails || !promise(temper.key, before, way.day))) return way;
    }
  }
  return null;
}

/** How far a plan goes with what its name says, in minutes, on a day that was planned once already. */
function doing(before: Day, { day, more }: Found, temper: Temper): number {
  const minutes = (things: Thing[]) => things.reduce((sum, t) => sum + t.end - t.start, 0);
  const given = before.things.filter((was) => was.state !== "on" && isAhead(before, was)).map(on);
  /** What was given up before today broke again, and happens after all. */
  const back = (about: Thing[]) =>
    minutes(about.filter((was) => day.things.some((t) => t.key === was.key && t.state === "on")));
  switch (temper.key) {
    case "ask":
      return minutes(day.things.filter((t) => t.state === "on" && isAhead(day, t) && !inThing(t, "you")));
    case "keep":
      return back(given);
    case "people":
      return back(withYourPeople({ ...before, things: given })) + temper.does(more);
    default:
      return temper.does(more);
  }
}
