// When all eight are done: whoever made the same day as somebody else gets another go, and then the best comes first.
// The rules look at thousands of days for this. A mutation is stopped after a second, so it is an action.
import { v } from "convex/values";
import { further, isAlike, promise, quieter, TEMPERS, trueWay } from "day-rules";
import type { Day, TemperKey } from "day-rules";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalAction } from "./_generated/server";
import type { Pull } from "./crew";
import { watched } from "./report";
import { shapeOf, shapesOf } from "./same";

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
/** `byRules`: these levers and no others. `doing` is what a person reads meanwhile. */
export type Again = { agent: Id<"agents">; pulls: Pull[]; doing: string; byRules: boolean };
/** What the eight look like next to each other. `like` is the shape of the first plan that comes to the same day. */
export type Looked = { agent: Id<"agents">; shape: string; like: string; untrue: string | null };
export type ToCompare = {
  real: Day;
  /** Our pick already. It is not asked for another day. */
  first: Id<"agents"> | null;
  made: (Omit<Made, "day"> & { at: { world: string; day: Id<"days"> } })[];
} | null;

export const plans = internalAction({
  args: { ask: v.id("asks") },
  handler: (ctx, { ask }) =>
    watched("compare.plans", async () => {
      const seen: ToCompare = await ctx.runQuery(internal.crew.toCompare, { ask });
      const made: Made[] = await Promise.all(
        (seen?.made ?? []).map(async ({ at, ...one }) => ({
          ...one,
          day: await ctx.runQuery(internal.crew.dayIn, at),
        })),
      );
      const ways = seen ? waysOn(seen.real, made, seen.first) : [];
      const settled = made.filter(
        ({ agent, key }) => key !== "quiet" && !ways.some((way) => way.agent === agent),
      );
      await ctx.runMutation(internal.crew.compared, {
        ask,
        marks: made.map(({ mark }) => mark),
        ways,
        best: seen ? lookAt(seen.real, ways.length ? settled : made) : [],
      });
    }),
});

const temperOf = (key: TemperKey) => TEMPERS.find((one) => one.key === key)!;

/** Who goes again, and how. Whoever tells the fewest people is looked at last, when the others are what they will be. */
function waysOn(real: Day, made: Made[], first: Id<"agents"> | null): Again[] {
  const ways = waysBack(real, made, first);
  return ways.length ? ways : fewerMessages(real, made);
}

/** The best first, with who came to the same day as somebody before them, and why the name of a plan is not true when no plan can make it so. */
function lookAt(real: Day, made: Made[]): Looked[] {
  const all = made.map((one) => ({ ...one, untrue: promise(one.key, real, one.day) }));
  const best = bestFirst(all, ({ untrue }) => !untrue).map((id) => all.find(({ agent }) => agent === id)!);
  const likes = shapesOf(
    real,
    best.map(({ day, problems }) => ({ day, works: !problems })),
  );
  return best.map(({ agent, day, untrue }, i) => ({ agent, shape: shapeOf(day), like: likes[i]!, untrue }));
}

/** So often at most, and then the plan says itself that another one needs fewer messages. */
const OFTEN = 3;
function fewerMessages(real: Day, made: Made[]): Again[] {
  const mine = made.find(({ key }) => key === "quiet");
  if (!mine || mine.again >= OFTEN) return [];
  const others = made.filter((one) => one !== mine).map(({ day }) => day);
  const way =
    quieter(real, mine.day, others) ??
    (promise("quiet", real, mine.day) && trueWay(real, temperOf("quiet"), others));
  const doing = "Another plan needs fewer messages, so trying again";
  return way ? [{ agent: mine.agent, pulls: way.pulls as Pull[], doing, byRules: true }] : [];
}

/**
 * For whoever has the same day as somebody else: a way to go further with what the name of their plan says, if there is one.
 * The others agree. A day with few ways out gets fewer than eight plans, and not one that is only different. And for whoever
 * does not do what the name says: a way that does.
 */
function waysBack(real: Day, all: Made[], first: Id<"agents"> | null): Again[] {
  const made = all.map(({ agent, key, again, day, problems }) => ({ agent, key, again, day, problems }));
  // One of them keeps the day they share: whoever wants to tell the fewest people, or else the last who finds nothing better.
  // When it takes more messages than it has to, that is the first who should not keep it.
  const place = ({ key, day }: { key: TemperKey; day: Day }) =>
    key !== "quiet" ? 0 : promise(key, real, day) ? -1 : 1;
  const order = made.toSorted((a, b) => place(a) - place(b));
  const ways: Again[] = [];
  for (const one of order) {
    if (one.again > 1 || one.agent === first) continue;
    const temper = temperOf(one.key),
      others = made.filter((other) => other !== one).map(({ day }) => day);
    const apart = others.some((day) => isAlike(real, day, one.day))
      ? further(real, temper, [...others, one.day])
      : null;
    // Whoever tells the fewest people is only right next to the others, so that one comes last.
    const isUntrue = one.key !== "quiet" && !one.problems && promise(one.key, real, one.day) !== null;
    const way = apart ?? (isUntrue ? trueWay(real, temper, others) : null);
    if (!way) continue;
    one.day = way.day;
    const doing = apart
      ? "Same as another plan, so trying again"
      : `This is not yet "${temper.name}", so trying again`;
    ways.push({ agent: one.agent, pulls: way.pulls as Pull[], doing, byRules: false });
  }
  return ways;
}

/** A day that works comes before one that does not, then what does as they asked, then what keeps the big thing, then what is worth most. */
export function bestFirst<One extends Marked>(made: One[], isTrue: (one: One) => boolean): Id<"agents">[] {
  return made
    .map((one, index) => ({ one, worth: worth(one.measure) - (isTrue(one) ? 0 : NOT_AS_IT_SAYS), index }))
    .sort(
      (a, b) =>
        a.one.problems - b.one.problems ||
        a.one.unkept - b.one.unkept ||
        +b.one.measure.keptBig - +a.one.measure.keptBig ||
        b.worth - a.worth ||
        a.index - b.index,
    )
    .map(({ one }) => one.agent);
}

/** Nobody gives up a birthday only because the other plan has the wrong name. */
const NOT_AS_IT_SAYS = 1;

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
