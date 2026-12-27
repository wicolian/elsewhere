// The levers of a day. These are the app's own functions: you pull them on the real day or in a plan, and an agent pulls
// the very same ones in its copy. The rules and the sentences live in `day-rules`, next to what they do.
import { changes, LeverError, measure, problems, pull, unkept, unsolved } from "day-rules";
import type { Day, Measure } from "day-rules";
import { v } from "convex/values";
import type { Infer, PropertyValidators } from "convex/values";
import { CREW, enter, key, refuse } from "./access";
import type { Key } from "./access";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { tellPlans } from "./desk";
import { internalMutation, mutation } from "./elsewhere";
import { retell } from "./letters";
import type { Ctx } from "./letters";
import { THINGS } from "./sizes";
import { asItWas, asSaved, load, save } from "./rows";
import { shapeOf } from "./same";
import { outcome, place, pulled } from "./schema";

type Outcome = Infer<typeof outcome>;

/** A lever of the rules. The only thing they cannot know is how much of a day they have the time to plan. */
function pullOn(day: Day, name: string, args: Record<string, unknown>) {
  if (name === "add" && day.things.length >= THINGS)
    throw new LeverError(`A day holds ${THINGS} things at most.`);
  return pull(day, name, args);
}

/** Make a change stick, for real or in the copy we are in, and bring everything that follows from it up to date. */
async function apply(ctx: Ctx, row: Doc<"days">, before: Day, after: Day): Promise<Outcome> {
  await save(ctx, row, before, after);
  const first = ctx.world ? await asItWas(ctx, after) : before;
  return { ...sumUp(first, after), letters: await retell(ctx, row, first, after) };
}

function sumUp(before: Day, after: Day): Omit<Outcome, "letters"> {
  const missed = unkept(before, after),
    left = unsolved(after, before);
  return {
    problems: problems(after, before).map(({ says }) => says),
    changes: changes(before, after).map(({ says, thing, kind }) => ({ says, thing, kind })),
    measure: inShort(measure(before, after)),
    shape: shapeOf(after),
    ...(missed.length ? { unkept: missed } : {}),
    ...(left.length ? { unsolved: left } : {}),
  };
}

/** The numbers a screen shows. The rules weigh a few more. */
const inShort = (all: Measure) =>
  Object.fromEntries(
    Object.keys(outcome.fields.measure.fields).map((name) => [name, all[name as keyof Measure]]),
  ) as Outcome["measure"];

/**
 * For an agent, in its copy. `crew.ts` has checked its lease. Pulls one lever after another. One that the rules refuse
 * changes nothing. A plan of the rules stops there (`strict`), and a model hears why and goes on. With no lever at all it
 * only says what the copy comes to now. `isAfresh` starts from the day as it broke, and nothing of what was in the copy stays.
 */
export const byCrew = internalMutation({
  args: {
    day: v.id("days"),
    pulls: v.array(pulled),
    strict: v.boolean(),
    isAfresh: v.boolean(),
    not: v.array(v.object({ who: v.string(), titles: v.union(v.array(v.string()), v.null()) })),
  },
  returns: v.object({
    told: v.array(v.object({ says: v.string(), done: v.boolean() })),
    outcome: v.union(outcome, v.null()),
    /** The day in the copy now, so whoever wants to know need not read it again. */
    now: v.any(),
  }),
  handler: async (ctx, { day, pulls, strict, isAfresh, not }) => {
    if (!ctx.world) throw new Error("An agent only works in a copy");
    const { day: row } = await enter(ctx, day, CREW, "change");
    const before = await load(ctx, row);
    let after = isAfresh ? await asItWas(ctx, before) : before;
    const told: { says: string; done: boolean }[] = [];
    for (const { name, args } of pulls) {
      try {
        const title = after.things.find((one) => one.key === args.thing)?.title;
        if (title && not.some(({ who, titles }) => who === args.to && (titles?.includes(title) ?? true)))
          throw new LeverError("They can't take this one. Ask somebody else.");
        const done = pullOn(after, name, args);
        after = done.day;
        told.push({ says: done.says, done: true });
      } catch (error) {
        if (!(error instanceof LeverError)) throw error;
        told.push({ says: error.message, done: false });
        if (strict) break;
      }
    }
    const isSame = after === before && pulls.length > 0;
    return {
      told,
      outcome: isSame ? null : await apply(ctx, row, before, after),
      now: asSaved(before, after),
    };
  },
});

/** Back to how a copy was a moment ago, whatever has been pulled in it since. */
export const backTo = internalMutation({
  args: { day: v.id("days"), was: v.string() },
  returns: outcome,
  handler: async (ctx, { day, was }) => {
    if (!ctx.world) throw new Error("The real day is not put back like this");
    const { day: row } = await enter(ctx, day, CREW, "change");
    const before = await load(ctx, row);
    return await apply(ctx, row, before, { ...(JSON.parse(was) as Day), minute: before.minute });
  },
});

/** What every lever is told. What it needs besides is checked by its own validators, and then by the rules. */
type Told = Key & { day: string } & Record<string, unknown>;

const lever = <Args extends PropertyValidators>(name: string, args: Args) =>
  mutation({
    args: { day: v.id("days"), ...key, ...args },
    returns: v.string(),
    handler: async (ctx, told) => {
      const { day: id, visitor, share, ...given } = told as Told;
      const { day } = await enter(ctx, id, { visitor, share }, "change");
      await ctx.runMutation(internal.crew.slowDown, { day: day._id, world: ctx.world?.id });
      const before = await load(ctx, day);
      const { day: after, says } = explained(() => pullOn(before, name, given));
      const outcome = await apply(ctx, day, before, after);
      if (ctx.world)
        await ctx.runMutation(internal.crew.noted, { world: ctx.world.id, doing: says, outcome });
      else await tellPlans(ctx, day._id);
      return says;
    },
  });

/** The rules explain a refusal in a sentence. Pass it on to whoever asked. */
function explained<T>(doing: () => T): T {
  try {
    return doing();
  } catch (error) {
    if (error instanceof LeverError) refuse(error.message);
    throw error;
  }
}

const thing = v.string(),
  minute = v.number();
export const move = lever("move", { thing, start: minute });
export const shorten = lever("shorten", { thing, minutes: v.number() });
export const hand = lever("hand", { thing, to: v.string() });
export const trust = lever("trust", { thing, to: v.string() });
export const split = lever("split", { thing, at: minute, to: v.string() });
export const drop = lever("drop", { thing });
export const later = lever("later", { thing });
export const goOnline = lever("goOnline", { thing });
export const atHome = lever("atHome", { thing });
export const ride = lever("ride", { thing, to: v.string() });
export const borrow = lever("borrow", { thing });
export const add = lever("add", {
  title: v.string(),
  place,
  where: v.optional(v.string()),
  start: minute,
  minutes: v.number(),
  doer: v.optional(v.string()),
  with: v.optional(v.array(v.string())),
});
export const restore = lever("restore", { thing });
