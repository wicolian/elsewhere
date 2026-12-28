// When all eight are done: whoever made the same day as somebody else gets another go, and then the best comes first.
// The rules look at thousands of days for this. A mutation is stopped after a second, so it is an action.
import type { FunctionArgs } from "convex/server";
import { v } from "convex/values";
import {
  canBeOutdone,
  further,
  isAlike,
  isOutdone,
  outdoing,
  promise,
  TEMPERS,
  trueWay,
  wayIn,
} from "day-rules";
import type { Day, TemperKey } from "day-rules";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalAction } from "./_generated/server";
import type { ActionCtx } from "./_generated/server";
import type { Pull } from "./crew";
import { watched } from "./report";
import { shapeOf, shapesOf } from "./same";
import { missedBeside, stands } from "./talk/pitch";
import { traced } from "./trace";

type Outcome = NonNullable<Doc<"agents">["outcome"]>;
export type Marked = {
  agent: Id<"agents">;
  key: TemperKey;
  again: number;
  problems: number;
  /** What they asked of every plan and this one does not do. */
  unkept: number;
  measure: Outcome["measure"];
  shape: Outcome["shape"];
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
  isSample: boolean;
  startedAt: number;
} | null;

export const plans = internalAction({
  args: { ask: v.id("asks") },
  handler: (ctx, { ask }) => watched("compare.plans", () => compareThem(ctx, ask)),
});

/** The same day is the same object. What the rules find out about a day is kept with the object, and it takes them long. */
export type Known = (day: Day) => Day;
/** `ready`: days that somebody has looked at before. */
export function known(ready: readonly Day[] = []): Known {
  const days = new Map(ready.map((day) => [asText(day), day]));
  return (day) => {
    const all = asText(day),
      had = days.get(all);
    if (!had) days.set(all, day);
    return had ?? day;
  };
}

/** The same for the same day, whatever order its parts were sent in. */
const asText = (day: Day) =>
  JSON.stringify(day, (_, part: unknown) =>
    part && typeof part === "object" && !Array.isArray(part)
      ? Object.fromEntries(Object.entries(part).sort(([a], [b]) => (a < b ? -1 : 1)))
      : part,
  );

/** `order`: how somebody who has looked at all of them would tell them, on a day that no rule understands. */
export async function compareThem(
  ctx: ActionCtx,
  ask: Id<"asks">,
  same: Known = known(),
  order?: Id<"agents">[],
): Promise<void> {
  const seen: ToCompare = await ctx.runQuery(internal.crew.toCompare, { ask });
  if (!seen) return void (await compared(ctx, { ask, marks: [], ways: [], best: [] }));
  const { first, isSample, startedAt } = seen,
    real = same(seen.real);
  await traced({ ask, isSample, name: "Compare the eight", op: "day.compare" }, async (its) => {
    const made: Made[] = await its.piece({ name: "read the eight days", op: "day.copy" }, () =>
      Promise.all(
        seen.made.map(async ({ at, ...one }) => ({
          ...one,
          day: await ctx.runQuery(internal.crew.dayIn, at),
        })),
      ),
    );
    const { ways, best } = its.piece({ name: "is any of them the same?", op: "day.rules" }, () => {
      if (real.friend) return { ways: [], best: asTold(real, made, order) };
      const ways = waysOn(real, made, first);
      return { ways, best: ways.length ? early(real, made, ways) : lookAt(real, made) };
    });
    its.note({
      "compare.sent_back": ways.length,
      "compare.who": ways.map(({ agent }) => made.find((one) => one.agent === agent)!.key).join(),
    });
    const marks = made.map(({ mark }) => mark);
    await its.piece({ name: "say who is first", op: "day.copy" }, () =>
      compared(ctx, { ask, marks, ways, best }),
    );
    // Nobody goes again, so this is what somebody was waiting for.
    if (!ways.length)
      its.told({
        ...{ name: "asked for eight to eight ready", op: "day.ask" },
        ...{ from: new Date(startedAt), to: new Date() },
      });
  });
}
const compared = (ctx: ActionCtx, news: FunctionArgs<typeof internal.crew.compared>) =>
  patiently(() => ctx.runMutation(internal.crew.compared, news));

/** So long to wait before each new try. */
const PAUSES_MS = [150, 400, 900, 2_000];
/**
 * All eight give back what they did not spend at the very moment they are compared, and whoever goes again takes from the same
 * purse. Convex refuses a mutation that others keep getting in the way of, and without another try nobody would be compared
 * until the clock runs out.
 */
async function patiently<Result>(act: () => Promise<Result>): Promise<Result> {
  for (const pause of PAUSES_MS)
    try {
      return await act();
    } catch {
      await new Promise((soon) => setTimeout(soon, pause * (1 + Math.random())));
    }
  return await act();
}

const temperOf = (key: TemperKey) => TEMPERS.find((one) => one.key === key)!;

/** Who goes again, and how. Whoever tells the fewest people is looked at last, when the others are what they will be. */
function waysOn(real: Day, made: Made[], first: Id<"agents"> | null): Again[] {
  const ways = waysBack(real, made, first);
  return ways.length ? ways : trades(real, made, first);
}

/**
 * Who may be our pick while others still make theirs different. It stays our pick, so its name has to hold whatever they
 * come back with: nobody can outdo it. How few people it takes shows only when all are done.
 * When all came to the same day, one of them keeps it all the same.
 */
function early(real: Day, made: Made[], ways: Again[]): Looked[] {
  // Better no pick for another second than one that gives up a birthday that somebody else has already kept.
  const least = Math.min(...made.map(givesUp));
  const isOne = isOneDay(real, made);
  const settled = made.filter(
    (one) =>
      one.key !== "quiet" &&
      givesUp(one) < least + MANY &&
      !ways.some(({ agent }) => agent === one.agent) &&
      !isOutdone(real, one, made) &&
      // On top nobody says "I couldn't".
      stands(one.key, real, one.day, { untrue: missedBeside(real, one, made) }) &&
      (isOne || !canBeOutdone(real, one)) &&
      !made.some((other) => losesLess(other, one)),
  );
  const isOpen = new Set(settled.filter((one) => isOne && canBeOutdone(real, one)).map(({ agent }) => agent));
  return lookAt(real, settled).sort((a, b) => +isOpen.has(a.agent) - +isOpen.has(b.agent));
}

/** The best first, with who came to the same day as somebody before them, and why the name of a plan is not true when no plan can make it so. */
function lookAt(real: Day, made: Made[]): Looked[] {
  const all = made.map((one) => ({ ...one, untrue: missedBeside(real, one, made) }));
  const best = bestFirst(all, (one) => stands(one.key, real, one.day, one)).map((id) =>
    all.find(({ agent }) => agent === id)!,
  );
  const likes = shapesOf(
    real,
    best.map(({ day, problems }) => ({ day, works: !problems })),
  );
  return best.map(({ agent, day, untrue }, i) => ({ agent, shape: shapeOf(day), like: likes[i]!, untrue }));
}

/** On a day that a friend has read no name of a plan is held against it, and what they said is the order. */
function asTold(real: Day, made: Made[], order: Id<"agents">[] = []): Looked[] {
  const place = ({ agent }: Made) => (order.includes(agent) ? order.indexOf(agent) : order.length);
  const told = bestFirst(made, () => true).map((id) => made.find(({ agent }) => agent === id)!);
  if (order.length) told.sort((a, b) => place(a) - place(b));
  // "If your neighbour can't" keeps more than the best one at times, and is still only for when that one falls through.
  const isIf = ({ day }: Made) => /^if /i.test(wayIn(real, day)?.says ?? "");
  const best = leastLost(told).sort((a, b) => +isIf(a) - +isIf(b));
  const likes = shapesOf(
    real,
    best.map(({ day }) => ({ day, works: true })),
  );
  return best.map(({ agent, day }, i) => ({ agent, shape: shapeOf(day), like: likes[i]!, untrue: null }));
}

/** What does not happen today, no part of it either. */
function gone(shape: string): string[] {
  const lines = shape.split("\n").map((line) => line.split(" ")),
    isOff = ([, state]: string[]) => state === "off" || state === "later",
    whole = ([key]: string[]) => key!.split("~")[0]!;
  const on = new Set(lines.filter((line) => !isOff(line)).map(whole));
  return [...new Set(lines.filter(isOff).map(whole))].filter((key) => !on.has(key));
}

/** Whether `mine` keeps all that `other` keeps and something else too, and is no worse in what counts more. */
function losesLess(mine: Marked, other: Marked): boolean {
  if (mine.problems > other.problems || mine.unkept > other.unkept) return false;
  if (other.measure.keptBig && !mine.measure.keptBig) return false;
  const less = gone(mine.shape),
    more = gone(other.shape);
  return less.length < more.length && less.every((key) => more.includes(key));
}

/** The same order, but nobody reads first about a plan that cancels swimming and the party when another cancels only swimming. */
export function leastLost<One extends Marked>(made: One[]): One[] {
  const left = [...made],
    best: One[] = [];
  while (left.length) {
    const next = left.findIndex((one) => !left.some((other) => losesLess(other, one)));
    best.push(...left.splice(next, 1));
  }
  return best;
}

/** So many more things that do not happen today */
const MANY = 2;
const givesUp = ({ measure }: Marked) => measure.dropped + measure.later;

/** When all that work are the same day to whoever lives it, there is nothing left to choose. */
const isOneDay = (real: Day, made: { day: Day; problems: number }[]) => {
  const [first, ...rest] = made.filter(({ problems }) => !problems);
  return rest.length > 0 && rest.every(({ day }) => isAlike(real, day, first!.day));
};

/** So often at most, and then a plan says itself that it is not all its name says. */
const OFTEN = 3;
/**
 * Now that they are what they will be: nobody "keeps every promise" next to a plan that cancels less. Whoever is outdone at
 * what their name says trades their plan for one that is not, by the rules, so that it is there at once.
 */
function trades(real: Day, all: Made[], first: Id<"agents"> | null): Again[] {
  const made = all.map(({ agent, key, again, day, problems }) => ({ agent, key, again, day, problems }));
  const ways: Again[] = [];
  for (const one of made) {
    if (one.again >= OFTEN || one.agent === first) continue;
    const way = outdoing(real, one, made);
    if (!way) continue;
    // The only other choice they have is worth more than a name that is true to the letter.
    const after = made.map((other) => (other === one ? { ...one, day: way.day, problems: 0 } : other));
    if (isOneDay(real, after) && !isOneDay(real, made)) continue;
    one.day = way.day;
    const doing = one.key === "quiet" ? "Another plan asks fewer people" : "Another plan does more of this";
    ways.push({
      agent: one.agent,
      pulls: way.pulls as Pull[],
      doing: `${doing}. Still thinking`,
      byRules: true,
    });
  }
  return ways;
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
    // Eight times the same is no choice. Whoever was sent back once and has it still gets another day from the rules, also when
    // that does a bit less.
    const isOnly = one.again > 0 && isOneDay(real, made);
    if (one.again >= (isOnly ? OFTEN : 2) || one.agent === first) continue;
    const temper = temperOf(one.key),
      others = made.filter((other) => other !== one).map(({ day }) => day);
    const other = others.some((day) => isAlike(real, day, one.day))
      ? further(real, temper, [...others, one.day])
      : null;
    // Being different is no reason to do less of what the name says.
    const isLess =
      !isOnly &&
      other &&
      !isOutdone(real, one, made) &&
      isOutdone(real, { key: one.key, day: other.day }, made);
    const apart = isLess ? null : other;
    // Whoever tells the fewest people is only right next to the others, so that one comes last.
    const isUntrue = one.key !== "quiet" && !one.problems && promise(one.key, real, one.day) !== null;
    const way = apart ?? (isUntrue ? trueWay(real, temper, others) : null);
    if (!way) continue;
    const after = made.map((each) => (each === one ? { ...one, day: way.day, problems: 0 } : each));
    if (!isOneDay(real, made) && isOneDay(real, after)) continue;
    one.day = way.day;
    const doing = apart
      ? "Somebody else has this one. Still thinking"
      : "Not good enough yet. Still thinking";
    ways.push({ agent: one.agent, pulls: way.pulls as Pull[], doing, byRules: isOnly });
  }
  return ways;
}

/** A day that works comes before one that does not, then what does as they asked, then what keeps the big thing, then what is worth most. */
export function bestFirst<One extends Marked>(made: One[], isTrue: (one: One) => boolean): Id<"agents">[] {
  const best = made
    .map((one, index) => ({ one, worth: worth(one.measure) - (isTrue(one) ? 0 : NOT_AS_IT_SAYS), index }))
    .sort(
      (a, b) =>
        a.one.problems - b.one.problems ||
        a.one.unkept - b.one.unkept ||
        +b.one.measure.keptBig - +a.one.measure.keptBig ||
        b.worth - a.worth ||
        a.index - b.index,
    )
    .map(({ one }) => one);
  return leastLost(best).map(({ agent }) => agent);
}

/** Whoever could not keep their word steps back. But nobody gives up a birthday only because the other plan has the wrong name. */
const NOT_AS_IT_SAYS = 4;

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
