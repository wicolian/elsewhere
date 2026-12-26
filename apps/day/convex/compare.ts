// When all eight are done: whoever made the same day as somebody else gets another go, and then the best comes first.
// The rules look at thousands of days for this. A mutation is stopped after a second, so it is an action.
import { v } from "convex/values";
import { further, promise, TEMPERS } from "day-rules";
import type { Day, TemperKey } from "day-rules";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalAction } from "./_generated/server";
import type { Pull } from "./crew";
import { watched } from "./report";
import { shapeOf } from "./same";

type Outcome = NonNullable<Doc<"agents">["outcome"]>;
export type Marked = {
  agent: Id<"agents">;
  key: TemperKey;
  again: number;
  problems: number;
  /** What they asked of every plan and this one does not do. */
  unkept: number;
  measure: Outcome["measure"];
};
/** `mark` changes when the plan does. */
export type Made = Marked & { day: Day; mark: string };
export type ToCompare = { real: Day; made: Made[] } | null;

export const plans = internalAction({
  args: { ask: v.id("asks") },
  handler: (ctx, { ask }) =>
    watched("compare.plans", async () => {
      const seen: ToCompare = await ctx.runQuery(internal.crew.toCompare, { ask });
      const ways = seen ? waysApart(seen.real, seen.made) : [];
      await ctx.runMutation(internal.crew.compared, {
        ask,
        marks: seen?.made.map(({ mark }) => mark) ?? [],
        ways,
        best:
          seen && !ways.length
            ? bestFirst(seen.made, ({ key, day }) => promise(key, seen.real, day) === null)
            : [],
      });
    }),
});

const temperOf = (key: TemperKey) => TEMPERS.find((one) => one.key === key)!;

/**
 * For whoever has the same day as somebody else: a way to go further with what the name of their plan says, if there is one.
 * The others agree. A day with few ways out gets fewer than eight plans, and not one that is only different.
 */
function waysApart(real: Day, all: Made[]): { agent: Id<"agents">; pulls: Pull[] }[] {
  const made = all.map(({ agent, key, again, day }) => ({ agent, key, again, day, shape: shapeOf(day) }));
  // One of them keeps the day they share: whoever wants to tell the fewest people, or else the last who finds nothing better.
  const order = made.toSorted((a, b) => +(a.key === "quiet") - +(b.key === "quiet"));
  const ways: { agent: Id<"agents">; pulls: Pull[] }[] = [];
  for (const one of order) {
    if (one.again > 1 || !made.some((other) => other !== one && other.shape === one.shape)) continue;
    const way = further(
      real,
      temperOf(one.key),
      made.map(({ day }) => day),
    );
    if (!way) continue;
    [one.day, one.shape] = [way.day, shapeOf(way.day)];
    ways.push({ agent: one.agent, pulls: way.pulls as Pull[] });
  }
  return ways;
}

/** A day that works comes before one that does not, then what does as they asked, then what keeps the big thing, then what is true to its name. */
export function bestFirst<One extends Marked>(made: One[], isTrue: (one: One) => boolean): Id<"agents">[] {
  return made
    .map((one, index) => ({ one, isTrue: isTrue(one), worth: worth(one.measure), index }))
    .sort(
      (a, b) =>
        a.one.problems - b.one.problems ||
        a.one.unkept - b.one.unkept ||
        +b.one.measure.keptBig - +a.one.measure.keptBig ||
        +b.isTrue - +a.isTrue ||
        b.worth - a.worth ||
        a.index - b.index,
    )
    .map(({ one }) => one.agent);
}

/** How good a day is to whoever lives it, whatever the temper of the agent that made it. */
const worth = ({ kept, moved, dropped, later, asks, slack, lost }: Marked["measure"]) =>
  3 * kept -
  moved -
  4 * dropped -
  2 * later -
  1.5 * asks.length +
  Math.min(slack, 30) / 15 -
  // A birthday is not a dentist's appointment.
  (lost.work + lost.home);
