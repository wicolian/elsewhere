import { measure } from "../measure.ts";
import type { Measure } from "../measure.ts";
import { cameFrom } from "../parts.ts";
import { isAhead, troubles } from "../problems.ts";
import { BROKEN } from "../tempers.ts";
import type { Temper } from "../tempers.ts";
import type { Day } from "../types.ts";
import { granted } from "../wishes/possible.ts";
import { isAlike } from "./apart.ts";
import { trimmer } from "./needed.ts";
import { options, put } from "./options.ts";
import { follow, replay, withReturns } from "./pulls.ts";
import type { Pull } from "./pulls.ts";

/** One thing you can do about one thing on the day, as levers that work. `fixes` is how many problems fewer there are after it. */
export type Way = { pulls: Pull[]; fixes: number };
export type Ways = { thing: string; ways: Way[] };

/** More than this for one thing, and nobody reads to the end. */
const MOST = 9;

type Tried = Way & { measure: Measure };
/** Eight planners ask about one day at the same moment, and only their taste differs. A day never changes, so keep what was tried. */
const tried = new WeakMap<Day, { before: Day; all: { thing: string; ways: Tried[] }[] }>();

/**
 * What can be done about a day right now, thing by thing. The levers on this list have all been pulled once, so a model that
 * picks from it never asks for something that cannot be. What fixes most comes first, and then what suits the temper.
 * `real` is the day as it was when it broke. What goes against their wishes is not on the list.
 */
export function ways(real: Day, now: Day, temper: Temper): Ways[] {
  const [before, day] = granted(real, now) as [Day, Day];
  let known = tried.get(day);
  if (known?.before !== before) tried.set(day, (known = { before, all: tryAll(before, day, now) }));
  // Every way leaves something broken. Which problem goes is on the list already, so only the rest of it counts here.
  const cost = ({ measure: m }: Tried) => temper.weigh(m) - m.problems * BROKEN;
  return known.all.map(({ thing, ways }) => ({
    thing,
    ways: [...ways]
      .sort((a, b) => b.fixes - a.fixes || cost(a) - cost(b))
      .slice(0, MOST)
      .map(({ pulls, fixes }) => ({ pulls, fixes })),
  }));
}

/** `real` is the day the levers are for, and `day` the same one with their wishes in it. */
function tryAll(before: Day, day: Day, real: Day) {
  const now = troubles(day, before).length;
  return day.things
    .filter((thing) => thing.state === "on" && isAhead(day, thing))
    .map((thing) => {
      const found = new Map<string, Tried>();
      for (const rows of options(day, thing, cameFrom(before, thing) ?? thing)) {
        const plan = replay(day, put(day, thing, rows)),
          pulls = plan && withReturns(real, day, plan.pulls, [thing]);
        if (!plan || !pulls?.length || (real !== day && !follow(real, pulls))) continue;
        const left = troubles(plan.day, before);
        const way = { pulls, fixes: now - left.length, measure: measure(before, plan.day, left) };
        found.set(JSON.stringify(pulls), way);
      }
      return { thing: thing.key, ways: [...found.values()] };
    })
    .filter(({ ways }) => ways.length > 0);
}

/**
 * A finished day without what it turned out not to need, as levers. A model solves one problem after the other, and what
 * helped with the first is often no use any more after the last. Null when `last`, what became of it since, is that already.
 * What sets it apart from `all` that the others made, if anything does, stays.
 */
export function tidied(
  real: Day,
  works: Day,
  temper: Temper,
  last = works,
  all: readonly Day[] = [],
): Pull[] | null {
  const [before, day, now, ...others] = granted(real, works, last, ...all) as [Day, Day, Day, ...Day[]];
  const whole = replay(before, day);
  if (!whole) return null;
  const isNew = (one: Day) => !others.some((other) => isAlike(before, one, other));
  const least = trimmer(before)(whole, temper, isNew(whole.day) ? (less) => isNew(less.day) : undefined);
  if (JSON.stringify(least.day.things) === JSON.stringify(now.things)) return null;
  if (before === real) return least.pulls;
  // It may only have worked with a favour of somebody they no longer want to ask.
  const pulls = withReturns(real, before, least.pulls),
    made = follow(real, pulls);
  return made && !troubles(made.day, real).length ? pulls : null;
}
