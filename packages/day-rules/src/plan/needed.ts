import { measure } from "../measure.ts";
import type { Measure } from "../measure.ts";
import { troubles } from "../problems.ts";
import type { Temper } from "../tempers.ts";
import type { Day } from "../types.ts";
import { hoursOf } from "./options.ts";
import { follow } from "./pulls.ts";
import type { Plan, Pull } from "./pulls.ts";

/** Fewer minutes than this and nobody notices that the plan does more of what its name says. */
const CLEARLY = 15;

type Tried = { plan: Plan; problems: number; measure: Measure } | null;
/** Leaves out of a plan what it does not need, as long as what is left is `fine`. */
export type Trim = (plan: Plan, temper: Temper, fine?: (less: Plan) => boolean) => Plan;

/**
 * No change without a reason. Every lever in a plan repairs something, or does what the name of the plan says.
 * So leave them out, one by one and two by two: a run that moved for nothing goes back to where it was.
 */
export function trimmer(before: Day): Trim {
  // The tempers ask about the same few days again and again.
  const tried = new Map<string, Tried>();
  const attempt = (pulls: Pull[]): Tried => {
    const id = JSON.stringify(pulls);
    let found = tried.get(id);
    if (found === undefined) tried.set(id, (found = make(before, pulls)));
    return found;
  };

  return function trim(plan, temper, fine = () => true) {
    const now = attempt(plan.pulls);
    if (!now) return plan;
    for (const extra of groups(plan.pulls)) {
      const less = attempt(plan.pulls.filter((p) => !extra.includes(p)));
      if (
        less &&
        less.problems <= now.problems &&
        !hasReason(now.measure, less.measure, temper) &&
        !isTooLate(before, now.plan.day, less.plan.day) &&
        fine(less.plan)
      )
        return trim(less.plan, temper, fine);
    }
    return plan;
  };
}

/** A dinner that begins late was made shorter because the kitchen closes, and no checker knows when that is. */
const isTooLate = (before: Day, now: Day, less: Day) =>
  less.things.some((t) => {
    const short = now.things.find(({ key }) => key === t.key),
      was = before.things.find(({ key }) => key === t.key);
    if (!short || !was || t.state !== "on" || t.start === was.start) return false;
    return t.start === short.start && t.end > short.end && t.start > hoursOf(before, was)[1];
  });

/** The plan does clearly more of what its name says, or it asks less of whoever helps most: you take Leo back when Dad had him for hours. */
const hasReason = (now: Measure, less: Measure, temper: Temper) =>
  (temper.does(now) - temper.does(less) >= CLEARLY && isWorthIt(now, less, temper)) ||
  less.heaviest > now.heaviest;
/** Nothing that was fine is given up for a name that is not true after it either, and never what today is about. */
export const isWorthIt = (now: Measure, less: Measure, temper: Temper) =>
  !temper.allOrNothing ||
  (now.gaveUpBig <= less.gaveUpBig && (temper.keeps(now) || now.spoiled <= less.spoiled));

function make(before: Day, pulls: Pull[]): Tried {
  const plan = follow(before, pulls);
  if (!plan) return null;
  const found = troubles(plan.day, before);
  return { plan, problems: found.length, measure: measure(before, plan.day, found) };
}

/** What may be too much: one lever, everything that happens to one thing, or to two things that only make room for each other. */
function groups(pulls: Pull[]): Pull[][] {
  const things = [...new Set(pulls.map((p) => p.args.thing))].map((key) =>
    pulls.filter((p) => p.args.thing === key),
  );
  return [
    ...pulls.map((p) => [p]),
    ...things.filter((all) => all.length > 1),
    ...things.flatMap((a, i) => things.slice(i + 1).map((b) => [...a, ...b])),
  ];
}
