import { measure } from "../measure.ts";
import type { Measure } from "../measure.ts";
import { isAhead } from "../problems.ts";
import type { Day, Thing } from "../types.ts";
import { search } from "./search.ts";

/** A finished day, and what became of everything on it. */
export type Found = { day: Day; more: Measure };
export const seen = (before: Day, day: Day): Found => ({ day, more: measure(before, day) });
/** Eight planners ask about one day at the same moment. A day never changes, so keep what was found. */
const kept = new WeakMap<Day, Found[]>();
/** Every finished day the search comes across, from the day as it is, and with one thing that was given up back on it. */
export function candidates(before: Day, asking: Day): Found[] {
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
export const on = (thing: Thing): Thing => ({ ...thing, state: "on" });
