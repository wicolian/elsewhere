import { follow, withReturns } from "../plan/pulls.ts";
import type { Plan } from "../plan/pulls.ts";
import { troubles } from "../problems.ts";
import type { Day } from "../types.ts";
import { unkept } from "./unkept.ts";

/** It works, and does everything they asked of it that can be done. */
export const isAsAsked = (real: Day, day: Day): boolean =>
  !troubles(day, real).length && unkept(real, day).every(({ never }) => never);

/** A plan for the day in which their wishes have come true, as levers for the day as it is. Null when they don't work there. */
export function asAsked(real: Day, before: Day, plan: Plan | null): Plan | null {
  if (!plan || before === real) return plan;
  const made = follow(real, withReturns(real, before, plan.pulls));
  return made && isAsAsked(real, made.day) ? made : null;
}
