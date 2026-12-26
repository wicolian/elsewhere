import { measure } from "../measure.ts";
import type { Measure } from "../measure.ts";
import { troubles } from "../problems.ts";
import { BROKEN, TEMPERS } from "../tempers.ts";
import { considerate } from "../their-day.ts";
import type { Day } from "../types.ts";
import { candidates } from "./candidates.ts";
import { plan } from "./plan.ts";
import { follow, replay } from "./pulls.ts";
import type { Plan } from "./pulls.ts";
import { idOf, variants } from "./search.ts";

/** What somebody wants of a day. `cost`: lower is better, `isGood`: it is all they asked for. */
export type Sought = { cost(day: Day, more: Measure): number; isGood(day: Day): boolean };

/** Somebody who asks for one thing does not want another plan. */
const DEEPEST = 4;
/** With how many days that are not there yet the next step goes on. */
const KEEP = 8;
/** What a problem costs on the way there, where it may still be mended. */
const ON_THE_WAY = 7;

/** The days they may want that are a few changes away from this one, as levers for it, the best first. */
export function nearby(real: Day, day: Day, { cost, isGood }: Sought, most: number): Plan[] {
  const seen = new Set([idOf(day)]);
  const found: { day: Day; cost: number }[] = [];
  let level = [day];
  for (let depth = 0; depth < DEEPEST; depth++) {
    const next: { day: Day; cost: number }[] = [];
    for (const from of level)
      for (const other of [...variants(real, from), ...withoutOne(from)]) {
        const id = idOf(other);
        if (seen.has(id)) continue;
        seen.add(id);
        const wrong = troubles(other, real),
          more = measure(real, other, wrong);
        const one = { day: other, cost: cost(other, more) - more.problems * (BROKEN - ON_THE_WAY) };
        next.push(one);
        // What was split between two people cannot be put together again with levers.
        if (
          !wrong.length &&
          isGood(other) &&
          day.things.every(({ key }) => other.things.some((t) => t.key === key))
        )
          found.push(one);
      }
    level = next
      .sort((a, b) => a.cost - b.cost)
      .slice(0, KEEP)
      .map((one) => one.day);
  }
  const plans: Plan[] = [];
  for (const { day: other } of found.sort((a, b) => a.cost - b.cost)) {
    if (plans.length === most) break;
    // The levers have the last word, also on whether it still works when they made it.
    const way = replay(day, other);
    if (way?.pulls.length && isSound(real, way, isGood)) plans.push(way);
  }
  return plans;
}

/** A plan never calls off what can wait. Somebody who wants nobody asked about it may. What the day is about stays. */
const withoutOne = (day: Day): Day[] =>
  day.things
    .filter(({ key, state, weight }) => state !== "off" && weight < 3 && !isInParts(day, key))
    .map((gone) => ({
      ...day,
      things: day.things.map((one) => (one === gone ? { ...one, state: "off" as const } : one)),
    }));
const isInParts = (day: Day, key: string) =>
  key.includes("~") || day.things.some((one) => one.key.startsWith(`${key}~`));

/** After so many that the levers cannot make it is as good as certain that there is none. */
const TRIED = 20;
/** The same from the start, for when too much would have to change. `asked` is the day with what they want of every plan. */
export function afresh(real: Day, asked: Day, { cost, isGood }: Sought): Plan | null {
  const made = TEMPERS.flatMap(({ key }) => follow(real, plan(asked, key).pulls) ?? []).filter((way) =>
    isSound(real, way, isGood),
  );
  const known = real.wishes ? [] : candidates(real, considerate(real)).filter(({ day }) => isGood(day));
  const all = [
    ...made.map((way) => ({ way, day: way.day, cost: cost(way.day, measure(real, way.day)) })),
    ...known.map(({ day, more }) => ({ way: null, day, cost: cost(day, more) })),
  ].sort((a, b) => a.cost - b.cost);
  for (const { way, day } of all.slice(0, TRIED)) {
    const whole = way ?? replay(real, day);
    if (whole && isSound(real, whole, isGood)) return whole;
  }
  return null;
}
const isSound = (real: Day, { day }: Plan, isGood: Sought["isGood"]) =>
  !troubles(day, real).length && isGood(day);
