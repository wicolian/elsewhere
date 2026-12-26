import { measure } from "../measure.ts";
import type { Measure } from "../measure.ts";
import { inThing, isAhead, troubles } from "../problems.ts";
import { promise } from "../promise.ts";
import type { Temper } from "../tempers.ts";
import { considerate } from "../their-day.ts";
import type { Day, Thing } from "../types.ts";
import { asAsked } from "../wishes/as-asked.ts";
import { granted } from "../wishes/possible.ts";
import { isAlike } from "./apart.ts";
import { withYourPeople } from "./keeping.ts";
import { trimmer } from "./needed.ts";
import { plan } from "./plan.ts";
import { replay } from "./pulls.ts";
import type { Plan } from "./pulls.ts";
import { search } from "./search.ts";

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
    one.more.gaveUpBig <= least.more.gaveUpBig && doing(before, one, temper) - did >= CLEARLY;
  const trim = trimmer(before);
  // Nobody is asked for a favour on their own birthday, unless asking is what the plan is about and there is nobody else.
  const kind = considerate(before);
  for (const asking of temper.key === "ask" && kind !== before ? [kind, before] : [kind]) {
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

type Found = { day: Day; more: Measure };
const seen = (before: Day, day: Day): Found => ({ day, more: measure(before, day) });
/** Eight planners ask about one day at the same moment. A day never changes, so keep what was found. */
const kept = new WeakMap<Day, Found[]>();
/** Every finished day the search comes across, from the day as it is, and with one thing that was given up back on it. */
function candidates(before: Day, asking: Day): Found[] {
  let found = kept.get(asking);
  if (!found) {
    const starts = [
      asking,
      ...before.things
        .filter((was) => was.state !== "on" && isAhead(before, was) && !was.stuck)
        .map((was) => ({ ...asking, things: asking.things.map((t) => (t.key === was.key ? on(t) : t)) })),
    ];
    found = starts
      .flatMap((start) => search(start))
      .map(({ day }) => {
        // What came back and was given up again on the way is as it was.
        const things = day.things.map((t) => {
          const was = before.things.find(({ key }) => key === t.key);
          return was && was.state !== "on" && t.state !== "on" ? was : t;
        });
        const real = { ...before, things };
        return seen(before, real);
      })
      .filter(({ more }) => !more.problems);
    kept.set(asking, found);
  }
  return found;
}
const on = (thing: Thing): Thing => ({ ...thing, state: "on" });
