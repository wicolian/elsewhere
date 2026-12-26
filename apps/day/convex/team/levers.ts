// What happens inside a copy of a team's day. Same levers and same checks as for one person.
import {
  brokenIn,
  changes,
  LeverError,
  loads,
  problems,
  pull,
  teamAsks,
  teamCost,
  teamMeasure,
  teamTemper,
} from "day-rules";
import type { Day, TeamWay } from "day-rules";
import { v } from "convex/values";
import type { Infer } from "convex/values";
import { CREW, enter } from "../access";
import { internalMutation } from "../elsewhere";
import { asItWas, load, save } from "../rows";
import { clockOf } from "./door";
import { outcome, pulled, way } from "./tables";

export const pullIn = internalMutation({
  args: { day: v.id("days"), way, pull: pulled },
  returns: v.object({ says: v.string(), outcome: v.union(outcome, v.null()) }),
  handler: async (ctx, { day, way, pull: next }) => {
    if (!ctx.world) throw new Error("A plan only works in a copy");
    const { day: row } = await enter(ctx, day, CREW, "change");
    const before = await load({ db: ctx.db, now: clockOf(row.midnight) }, row);
    try {
      const { day: after, says } = pull(before, next.name, next.args);
      await save(ctx, row, before, after);
      return { says, outcome: sumUp(await asItWas(ctx, after), after, way) };
    } catch (error) {
      if (!(error instanceof LeverError)) throw error;
      return { says: error.message, outcome: null };
    }
  },
});

function sumUp(before: Day, after: Day, way: TeamWay): Infer<typeof outcome> {
  const left = problems(after, before),
    temper = teamTemper(way);
  const measure = teamMeasure(before, after, left.length, brokenIn(before));
  return {
    problems: left.map(({ says }) => says),
    changes: changes(before, after).map(({ says }) => says),
    loads: loads(before, after),
    asks: teamAsks(before, after),
    cost: teamCost(before, after, way, measure),
    untrue: temper.keeps(measure) ? null : temper.untrue,
  };
}
