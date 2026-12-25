import { cameFrom } from "../parts.ts";
import { isAhead } from "../problems.ts";
import { considerate } from "../their-day.ts";
import type { Day, Firm, Thing } from "../types.ts";
import { isDear } from "../words.ts";
import { NOTHING } from "./lost.ts";
import { FEW_STEPS, rescue } from "./rescue.ts";

const ahead = (day: Day) => day.things.filter((t) => t.state === "on" && isAhead(day, t));

/** What a plan has to hold on to when its name is a promise: which things, and what about them stays as it is. */
export const everything = ahead;
export const bigOnes = (day: Day) => ahead(day).filter((t) => t.weight === 3);
export const withYourPeople = (day: Day) =>
  ahead(day).filter((t) => [t.doer, ...t.with].some((who) => isDear(day, who)));

/** The same day, in which nobody can change what `firm` says about these things. */
export const pin = (before: Day, things: Thing[], firm: Firm[]): Day => ({
  ...before,
  things: before.things.map((t) =>
    things.includes(t) ? { ...t, firm: [...new Set([...t.firm, ...firm])] } : t,
  ),
});

/** Back to the things of `before`, as firm as they were. `pinned` is the day that `after` was made from. */
export function unpin(before: Day, pinned: Day, after: Day): Day {
  const was = new Map(pinned.things.map((t, i) => [t, before.things[i]!]));
  return {
    ...after,
    things: after.things.map((t) => was.get(t) ?? { ...t, firm: cameFrom(before, t)?.firm ?? t.firm }),
  };
}

/**
 * Any day that works and in which these things keep what `firm` says, also a silly one. Everything else may go.
 * Null: there is no such day, whatever you do. Undefined: it takes too long to find out.
 */
export function keeping(before: Day, things: Thing[], firm: Firm[]): Day | null | undefined {
  const pinned = pin(considerate(before), things, firm),
    saved = rescue(pinned, NOTHING, FEW_STEPS);
  return saved && unpin(before, pinned, saved);
}
