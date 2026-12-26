// Eight plans for a whole team, each in a copy of its day. The rules think, in one go and in about a second: a team is too
// many people for a model to answer while somebody waits. What they think of is pulled lever by lever in the copy, where it
// is checked again. This file is about the plans. What happens inside a copy is in `levers.ts`.
// elsewhere-ignore-file: this is about plans, so none of it is ever inside one
import { problems, TEAM_TEMPERS, TEAM_WAYS, teamPlan, teamTemper } from "day-rules";
import type { Day } from "day-rules";
import { v } from "convex/values";
import type { FunctionReturnType } from "convex/server";
import { refuse } from "../access";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalAction, internalMutation, internalQuery, mutation, query } from "../_generated/server";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { worlds } from "../elsewhere";
import { ASK_LIFE_MS, atMostForAll, STEP_MS } from "../limits";
import { sendAsks } from "./asks";
import { dayOf, enter, guestKey, tell, token, townOf } from "./door";
import { pulled, way } from "./tables";

/** When somebody looks whether the plans still move. All set at the start, so that one look that fails stops none of the others. */
const LOOKS_MS = [4, 8, 12, 16, 20, 25, 30, 35, 40, 50, 60].map((s) => s * 1_000),
  /** This long without a lever is too long, and after this long altogether it is over. */
  STUCK_MS = 3_000,
  PATIENCE_MS = 40_000;
const NEWS = 6;

const lastRound = (ctx: Pick<QueryCtx, "db">, town: Id<"towns">) =>
  ctx.db
    .query("townRounds")
    .withIndex("by_town", (q) => q.eq("town", town))
    .order("desc")
    .first();
const isOpen = ({ state }: Doc<"townRounds">) => state === "working" || state === "ready";
export const openRound = async (ctx: Pick<QueryCtx, "db">, town: Id<"towns">) => {
  const round = await lastRound(ctx, town);
  return round && isOpen(round) ? round : null;
};
const plansOf = (ctx: Pick<QueryCtx, "db">, round: Id<"townRounds">) =>
  ctx.db
    .query("townPlans")
    .withIndex("by_round", (q) => q.eq("round", round))
    .collect();

/** Throw the copies away, except one that has just been merged. */
export async function closeRound(ctx: MutationCtx, round: Doc<"townRounds">, kept: Doc<"townPlans"> | null) {
  for (const plan of await plansOf(ctx, round._id))
    if (plan._id !== kept?._id) await worlds.discard(ctx, plan.world);
  await ctx.db.patch("townRounds", round._id, { state: kept ? "kept" : "stopped", kept: kept?.way ?? null });
}

/** Eight copies of the day as it is now, and somebody to think about them. Nothing to do when the day works. */
export async function startRound(ctx: MutationCtx, town: Doc<"towns">, visitor: string, says: string) {
  const open = await lastRound(ctx, town._id);
  if (open && isOpen(open)) await closeRound(ctx, open, null);
  const { day } = await dayOf(ctx, town.day);
  if (!problems(day, day).length) return;
  await atMostForAll(ctx, "teamPlan", visitor, {
    visitor: "That is a lot of plans.",
    all: "That is all the planning we can do today.",
  });
  // Only the last eight are ever looked at.
  if (open) for (const { _id } of await plansOf(ctx, open._id)) await ctx.db.delete("townPlans", _id);
  const round = await ctx.db.insert("townRounds", { town: town._id, says, state: "working", kept: null });
  for (const { key, name } of TEAM_TEMPERS) {
    const world = await worlds.open(ctx, { name, meta: { day: town.day }, ttl: 2 * ASK_LIFE_MS });
    await ctx.db.insert("townPlans", {
      ...{ town: town._id, round, way: key, world },
      ...{ state: "working", doing: null, todo: null, outcome: null },
    });
  }
  await ctx.scheduler.runAfter(0, internal.team.plans.think, { round });
  for (const ms of LOOKS_MS) await ctx.scheduler.runAfter(ms, internal.team.plans.watch, { round });
  await ctx.scheduler.runAfter(ASK_LIFE_MS, internal.team.plans.stale, { round });
}

/** What there is to think about, while somebody still waits for it. */
export const dayIn = internalQuery({
  args: { round: v.id("townRounds") },
  handler: async (ctx, { round: id }): Promise<Day | null> => {
    const round = await ctx.db.get("townRounds", id);
    const town = round?.state === "working" ? await ctx.db.get("towns", round.town) : null;
    return town && (await dayOf(ctx, town.day)).day;
  },
});

/** Another number here, and everything is thought about again. For when the rules make other plans of the same day. */
const THOUGHTS = 1;
/** Nearly everybody breaks the same day in the same way, and there is one answer to that. */
async function nameOfDay(day: Day): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify([THOUGHTS, day]));
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return [...hash].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
const thoughtOf = (ctx: Pick<QueryCtx, "db">, day: string) =>
  ctx.db
    .query("townThoughts")
    .withIndex("by_day", (q) => q.eq("day", day))
    .first();

/** Not a mutation: those have a second, and on a slow day this takes longer. */
export const think = internalAction({
  args: { round: v.id("townRounds") },
  handler: async (ctx, { round }) => {
    const day: FunctionReturnType<typeof internal.team.plans.dayIn> = await ctx.runQuery(
      internal.team.plans.dayIn,
      { round },
    );
    if (!day) return;
    const name = await nameOfDay(day);
    if (await ctx.runMutation(internal.team.plans.remember, { round, day: name })) return;
    const found = TEAM_WAYS.map((way) => ({ way, pulls: teamPlan(day, way).pulls }));
    await ctx.runMutation(internal.team.plans.thought, { round, found, day: name });
  },
});

export const remember = internalMutation({
  args: { round: v.id("townRounds"), day: v.string() },
  handler: async (ctx, { round, day }): Promise<boolean> => {
    const known = await thoughtOf(ctx, day);
    if (known) await handOut(ctx, round, known.found);
    return known !== null;
  },
});

const found = v.array(v.object({ way, pulls: v.array(pulled) }));
export const thought = internalMutation({
  args: { round: v.id("townRounds"), found, day: v.string() },
  handler: async (ctx, { round, found, day }) => {
    if (!(await thoughtOf(ctx, day))) await ctx.db.insert("townThoughts", { day, found });
    await handOut(ctx, round, found);
  },
});

async function handOut(ctx: MutationCtx, round: Id<"townRounds">, found: Doc<"townThoughts">["found"]) {
  if ((await ctx.db.get("townRounds", round))?.state !== "working") return;
  for (const [i, plan] of (await plansOf(ctx, round)).entries()) {
    if (plan.state !== "working" || plan.todo) continue;
    const todo = found.find((one) => one.way === plan.way)?.pulls ?? [];
    if (!todo.length) await finish(ctx, plan, "failed");
    else {
      await ctx.db.patch("townPlans", plan._id, { todo, moved: Date.now() });
      // Not all at the same moment: eight at once are slower than eight in a row.
      await ctx.scheduler.runAfter(i * 200, internal.team.plans.step, { plan: plan._id });
    }
  }
}

/** One lever at a time, so that the change can be followed on the screen. */
export const step = internalMutation({
  args: { plan: v.id("townPlans") },
  handler: async (ctx, args) => {
    const plan = await ctx.db.get("townPlans", args.plan);
    if (plan?.state !== "working" || !plan.todo) return;
    if ((await ctx.db.get("townRounds", plan.round))?.state !== "working") return;
    const [next, ...todo] = plan.todo;
    const town = (await ctx.db.get("towns", plan.town))!;
    const { says, outcome } = await ctx.runMutation(internal.team.levers.pullIn, {
      ...{ world: plan.world, day: town.day, way: plan.way, pull: next! },
    });
    if (!outcome) return void (await finish(ctx, plan, "failed"));
    await ctx.db.patch("townPlans", plan._id, { doing: says, outcome, todo, moved: Date.now() });
    if (todo.length) await ctx.scheduler.runAfter(STEP_MS, internal.team.plans.step, args);
    // The copy says whether it works, and not whoever made the plan.
    else await finish(ctx, plan, outcome.problems.length ? "failed" : "done");
  },
});

async function finish(ctx: MutationCtx, plan: Doc<"townPlans">, state: "done" | "failed") {
  await ctx.db.patch("townPlans", plan._id, { state, todo: [] });
  if ((await plansOf(ctx, plan.round)).every((one) => one.state !== "working"))
    await ctx.db.patch("townRounds", plan.round, { state: "ready" });
}

/** A step that takes too long is never run again by itself, and its plan would be at work for ever. This picks it up. */
export const watch = internalMutation({
  args: { round: v.id("townRounds") },
  handler: async (ctx, { round: id }) => {
    const round = await ctx.db.get("townRounds", id);
    if (round?.state !== "working") return;
    const now = Date.now(),
      age = now - round._creationTime,
      isOver = age >= PATIENCE_MS,
      plans = await plansOf(ctx, id);
    // Thinking twice does no harm: a plan that has its levers keeps them.
    if (!isOver && age >= 2 * STUCK_MS && plans.some(({ state, todo }) => state === "working" && !todo))
      await ctx.scheduler.runAfter(0, internal.team.plans.think, { round: id });
    for (const plan of plans) {
      if (plan.state !== "working") continue;
      if (isOver) await finish(ctx, plan, "failed");
      // Nothing of a step that failed is left, so it can be done again.
      else if (plan.todo && now - (plan.moved ?? 0) >= STUCK_MS)
        await ctx.scheduler.runAfter(0, internal.team.plans.step, { plan: plan._id });
    }
  },
});

/** Nobody kept any of them. */
export const stale = internalMutation({
  args: { round: v.id("townRounds") },
  handler: async (ctx, args) => {
    const round = await ctx.db.get("townRounds", args.round);
    if (round && isOpen(round)) await closeRound(ctx, round, null);
  },
});

/** The plans went away before anybody kept one, or none of them worked. */
export const start = mutation({
  args: guestKey,
  returns: v.null(),
  handler: async (ctx, args) => {
    const { town } = await enter(ctx, args);
    const last = await lastRound(ctx, town._id);
    await startRound(ctx, town, args.visitor, last?.says ?? "Something does not work.");
    return null;
  },
});

/** One plan becomes everybody's day, in one transaction. The others are gone, and only now does anybody get asked. */
export const keep = mutation({
  args: { ...guestKey, way },
  returns: v.null(),
  handler: async (ctx, { way, ...args }) => {
    const { town, guest } = await enter(ctx, args);
    const round = await lastRound(ctx, town._id);
    if (!round || !isOpen(round)) refuse("Somebody else has kept a plan already.");
    const plan = (await plansOf(ctx, round._id)).find((one) => one.way === way);
    if (plan?.state !== "done" || !plan.outcome) refuse("This plan does not work yet. Keep another one.");
    const { day: before } = await dayOf(ctx, town.day);
    if (!(await worlds.merge(ctx, plan.world)).ok) refuse("The day has changed since. Plan again.");
    const { day: after } = await dayOf(ctx, town.day);
    if (problems(after, before).length) refuse("The day has changed since. Plan again.");
    await closeRound(ctx, round, plan);
    await tell(ctx, town._id, guest.cap, `kept "${plan.outcome.cost?.name ?? teamTemper(way).name}".`);
    await sendAsks(ctx, town, plan.outcome, before, after);
    return null;
  },
});

/** What is going on in a town: the plans, what people are asked, and who did what. */
export const desk = query({
  args: token,
  handler: async (ctx, args) => {
    const { _id: town } = await townOf(ctx, args.town);
    const round = await lastRound(ctx, town);
    const plans = round ? await plansOf(ctx, round._id) : [];
    const [asks, news] = await Promise.all([
      ctx.db
        .query("townAsks")
        .withIndex("by_town", (q) => q.eq("town", town))
        .order("desc")
        .take(40),
      ctx.db
        .query("townNews")
        .withIndex("by_town", (q) => q.eq("town", town))
        .order("desc")
        .take(NEWS),
    ]);
    return {
      round: round && {
        ...{ id: round._id, says: round.says, state: round.state, kept: round.kept },
        plans: plans.map(({ way, world, state, doing, outcome }) => {
          const { name, says } = teamTemper(way);
          // What it set out to be, from the first moment to the last. When it did not get there, `untrue` says so.
          return { way, name, says, world, state, doing, outcome };
        }),
      },
      asks: asks
        .filter(({ state }) => state !== "replaced")
        .reverse()
        .map(({ _id, who, text, state, waits }) => ({ id: _id, who, text, state, waits })),
      news: news.map(({ _id, _creationTime, by, says }) => ({ id: _id, at: _creationTime, by, says })),
    };
  },
});
