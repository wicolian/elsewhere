import { measure } from "../measure.ts";
import { troubles } from "../problems.ts";
import { promise } from "../promise.ts";
import type { Temper } from "../tempers.ts";
import type { Day } from "../types.ts";
import { isAsAsked } from "../wishes/as-asked.ts";
import { granted } from "../wishes/possible.ts";
import { plan } from "./plan.ts";
import { follow, replay, withReturns } from "./pulls.ts";
import type { Pull } from "./pulls.ts";
import { idOf, variants } from "./search.ts";

/** Changing three things about a plan makes its name true, or it was another plan all along. */
const DEEPEST = 3;
/** With how many days that are not there yet the next step goes on. */
const KEEP = 8;

/**
 * What the name of a plan says and the plan does not do. Null when it does, and also when nobody could: then the rules,
 * which look at far more days than a model does, have not found a way either.
 */
export function untrue(before: Day, day: Day, temper: Temper): string | null {
  const missed = promise(temper.key, before, day);
  if (!missed || missed.includes("whatever you do")) return null;
  const best = plan(before, temper.key).day;
  return troubles(best, before).length || promise(temper.key, before, best) ? null : missed;
}

/**
 * What to change about a plan that works, so that it does what its name says and still works: levers that go on from where
 * it is, for up to three things. Null when that is not enough.
 */
export function truer(real: Day, works: Day, temper: Temper): Pull[] | null {
  const [before, day] = granted(real, works) as [Day, Day];
  const found = makeTrue(before, day, temper),
    pulls = found && withReturns(works, day, found);
  const made = pulls && before !== real ? follow(works, pulls) : null;
  return pulls && (before === real || (made && isAsAsked(real, made.day))) ? pulls : null;
}

function makeTrue(before: Day, day: Day, temper: Temper): Pull[] | null {
  const isGood = (one: Day) => !troubles(one, before).length && !promise(temper.key, before, one);
  const seen = new Set([idOf(day)]);
  let level = [day];
  for (let depth = 0; depth < DEEPEST; depth++) {
    const next: { day: Day; works: boolean; cost: number }[] = [];
    for (const from of level)
      for (const other of variants(before, from)) {
        const id = idOf(other);
        if (seen.has(id)) continue;
        seen.add(id);
        const found = troubles(other, before);
        next.push({ day: other, works: !found.length, cost: temper.weigh(measure(before, other, found)) });
      }
    next.sort((a, b) => a.cost - b.cost);
    for (const { day: other, works } of next) {
      if (!works || promise(temper.key, before, other)) continue;
      // The levers have the last word, also on whether it still works when they made it.
      const way = isWithin(day, other) ? replay(day, other) : null;
      if (way?.pulls.length && isGood(way.day)) return way.pulls;
    }
    level = next.slice(0, KEEP).map((one) => one.day);
  }
  return null;
}

/** What was split between two people cannot be put together again with levers. */
const isWithin = (day: Day, other: Day) => {
  const keys = new Set(other.things.map((t) => t.key));
  return day.things.every((t) => keys.has(t.key));
};
