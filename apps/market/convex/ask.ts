// "What if" questions. An ask gives eight agents a world each, waits for their plans, and merges the one you keep.
import { clock, EVENING_ENDS, onTimePct } from "market-sim";
import type { Stats } from "market-sim";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { env, internalMutation, mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import { owned, refuse } from "./access";
import { agentsOf, discardPlans, openAsk, stopAsk } from "./desk";
import { worlds } from "./elsewhere";
import { AGENTS, ASK_BUSY_MS, ASK_LIFE_MS, limiter, QUESTION_CHARS, SPEND_PER_RUN } from "./limits";
import { quietAnswer, sentences, tellClash } from "./review";
import { TEMPERS } from "./search";
import { ridersToRestore, tidy } from "./tidy";
import { unpack } from "./trace";
import { readWish } from "./wish";

/** An ask needs some evening left to change. */
const SHORTEST_EVENING = 20;
/** A question about a storm that has not come yet brings it this soon, but only in the dreams. */
const STORM_IN = 10;

export const start = mutation({
  args: { city: v.id("cities"), visitor: v.string(), question: v.string() },
  returns: v.id("asks"),
  handler: async (ctx, args) => {
    const city = await owned(ctx, args.city, args.visitor);
    const question = args.question.trim();
    if (!question) refuse("Ask something first.");
    if (question.length > QUESTION_CHARS) refuse(`Keep the question under ${QUESTION_CHARS} letters.`);
    if (city.minute > EVENING_ENDS - SHORTEST_EVENING) refuse("The evening is nearly over. There is nothing left to plan.");
    if (!(await limiter.limit(ctx, "askPerVisitor", { key: args.visitor })).ok) refuse("That is all the questions for this hour. Try again later.");
    if (!(await limiter.limit(ctx, "askPerDay")).ok) refuse("The agents have answered all they can today. Try again tomorrow.");
    const earlier = await openAsk(ctx, city._id);
    if (earlier) await stopAsk(ctx, earlier);

    const { wish, heard } = readWish(question);
    const hasModel = !!(env.AGENT_BASE_URL && env.AGENT_API_KEY && env.AGENT_MODEL);
    const hasBudget = hasModel && (await limiter.check(ctx, "modelSpend", { count: AGENTS * SPEND_PER_RUN })).ok;
    const mode = hasBudget ? "ai" as const : "scripted" as const;
    const notes = [
      hasModel && !hasBudget && "The AI budget for today is used up, so scripted agents are looking instead.",
      heard.length > 0 ? `Taken into account: ${heard.join(", ")}.`
        : mode === "scripted" && "Scripted agents could not turn that question into rules, so they look for the best evening overall.",
      !city.storm && (wish.storm ? `No storm yet. In these evenings it breaks the Long Bridge at ${clock(city.minute + STORM_IN)}.`
        : "No storm has come yet, and these evenings stay dry."),
    ].filter(Boolean);

    const ask = await ctx.db.insert("asks", {
      city: city._id, question, wish, mode, state: "thinking", note: notes.join(" ") || null, kept: null, baseline: null, nothing: [], rowsInCity: 0,
      seed: Math.floor(Math.random() * 1e9), stormAt: !city.storm && wish.storm ? city.minute + STORM_IN : null,
    });
    for (const [index, { name }] of TEMPERS.slice(0, AGENTS).entries()) {
      const world = await worlds.open(ctx, { name, meta: { city: city._id } });
      await ctx.db.insert("agents", {
        city: city._id, ask, index, world, state: "looking", doing: "Looking at the city", dreams: 0, trace: null, inWorld: [], trying: [], best: null,
      });
    }
    await ctx.scheduler.runAfter(0, internal.dreams.nothing, { ask });
    await ctx.scheduler.runAfter(ASK_BUSY_MS, internal.ask.hurry, { ask });
    await ctx.scheduler.runAfter(ASK_LIFE_MS, internal.ask.expire, { ask });
    return ask;
  },
});

export const view = query({
  args: { ask: v.id("asks") },
  handler: async (ctx, args) => {
    const ask = await askOf(ctx, args.ask);
    const agents = await agentsOf(ctx, ask);
    const order = agents.filter(({ state, best }) => state === "done" && best).sort((a, b) => b.best!.rank - a.best!.rank);
    return {
      id: ask._id, question: ask.question, state: ask.state, mode: ask.mode, note: ask.note,
      baseline: ask.baseline, nothing: ask.nothing,
      dreams: agents.reduce((sum, { dreams }) => sum + dreams, 0),
      agents: agents.map((agent) => {
        const { index, world, state, doing, dreams, best } = agent;
        const { name, temper } = TEMPERS[index]!;
        const settled = state === "done" && best;
        return {
          index, name, temper, world, state, doing, dreams,
          trace: settled ? best.trace : agent.trace,
          best: best && short(best.stats),
          plan: (settled ? best.mix : agent.trying).map(({ says }) => says),
          rank: settled ? order.indexOf(agent) + 1 : null,
        };
      }),
    };
  },
});
const short = (stats: Stats) =>
  ({ onTimePct: onTimePct(stats), cash: stats.cash, angry: stats.angry, lost: stats.lost, minute: stats.minute });

/** The newest question of a city, so somebody who opens a shared link sees it too. */
export const latest = query({
  args: { city: v.id("cities") },
  returns: v.union(v.id("asks"), v.null()),
  handler: async (ctx, { city }) =>
    (await ctx.db.query("asks").withIndex("by_city", (q) => q.eq("city", city)).order("desc").first())?._id ?? null,
});

/** One recorded evening, for replay. */
export const trace = query({
  args: { trace: v.id("traces") },
  handler: async (ctx, args) => {
    const { agent, dream, from, until, curve, links, stats, ...packed } =
      (await ctx.db.get("traces", args.trace)) ?? refuse("That recording is gone.");
    return { agent, dream, trace: { from, until, ...unpack(packed), curve }, links, stats };
  },
});

/** What keeping this plan would do, right now. Live: a clash shows up the moment the city moves. */
export const review = query({
  args: { world: v.string() },
  handler: async (ctx, args) => {
    const { ask, agent } = await planOf(ctx, args.world);
    const [{ changes, effects, counts }, { clashes }] = await Promise.all([worlds.diff(ctx, agent.world), worlds.preview(ctx, agent.world)]);
    const open = clashes.filter((clash) => !quietAnswer(clash));
    return {
      sentences: sentences(changes),
      held: effects.map(({ label, kind, payload }) => ({ label, kind, count: (payload as { to: unknown[] }).to.length })),
      clashes: await Promise.all(open.map(async (clash) => tellClash(clash, await ctx.db.get(clash.id as Id<"orders">)))),
      counts,
      zeroCopied: { rowsInCity: ask.rowsInCity, rowsCopied: 0 as const, rowsChanged: counts.added + counts.changed + counts.removed },
    };
  },
});

/** Make a plan real: its decisions in one transaction, then the texts and refunds it was holding back. */
export const keep = mutation({
  args: { world: v.string(), visitor: v.string(), settle: v.optional(v.record(v.string(), v.union(v.literal("reality"), v.literal("world")))) },
  handler: async (ctx, args) => {
    const { ask, agent } = await planOf(ctx, args.world);
    const city = await owned(ctx, ask.city, args.visitor);
    if (agent.state !== "done" || !agent.best) refuse("This agent has no plan yet.");
    const { clashes } = await worlds.preview(ctx, agent.world);
    const quiet = clashes.flatMap((clash) => { const answer = quietAnswer(clash); return answer ? [[clash.key, answer] as const] : []; });
    const settle = { ...Object.fromEntries(quiet), ...args.settle };
    const orders = await ridersToRestore(ctx, clashes, settle);
    const merged = await worlds.merge(ctx, agent.world, { settle });
    if (!merged.ok)
      return { ok: false as const, clashes: await Promise.all(merged.clashes.map(async (clash) => tellClash(clash, await ctx.db.get(clash.id as Id<"orders">)))) };

    await discardPlans(ctx, ask, agent.world);
    await tidy(ctx, city._id, orders);
    const { curve } = (await ctx.db.get("traces", agent.best.trace))!;
    await ctx.db.patch("asks", ask._id, { state: "kept", kept: { world: agent.world, at: city.minute, predicted: curve } });
    await ctx.runMutation(internal.cities.note, { city: city._id, text: `${TEMPERS[agent.index]!.name}'s plan is now real.` });
    const { added, changed, removed, sent } = merged;
    return { ok: true as const, added, changed, removed, sent };
  },
});

export const stop = mutation({
  args: { ask: v.id("asks"), visitor: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const ask = await askOf(ctx, args.ask);
    await owned(ctx, ask.city, args.visitor);
    if (ask.state === "thinking" || ask.state === "ready") await stopAsk(ctx, ask);
    return null;
  },
});

/** What the kept plan's best dream said would happen, next to what then really did. */
export const track = query({
  args: { ask: v.id("asks") },
  handler: async (ctx, args) => {
    const { city, kept } = await askOf(ctx, args.ask);
    if (!kept) return null;
    const since = await ctx.db.query("curve").withIndex("by_city", (q) => q.eq("city", city).gte("stats.minute", kept.at)).collect();
    return { predicted: kept.predicted, actual: since.map(({ stats }) => stats), keptAt: kept.at };
  },
});

/** Agents that never came back do not hold up the others. */
export const hurry = internalMutation({
  args: { ask: v.id("asks") },
  handler: async (ctx, args) => {
    const ask = await ctx.db.get("asks", args.ask);
    if (ask?.state !== "thinking") return;
    for (const { _id, state } of await agentsOf(ctx, ask))
      if (state !== "done" && state !== "failed") await ctx.db.patch("agents", _id, { state: "failed", doing: "Ran out of time" });
    await ctx.db.patch("asks", ask._id, { state: "ready" });
  },
});

export const expire = internalMutation({
  args: { ask: v.id("asks") },
  handler: async (ctx, args) => {
    const ask = await ctx.db.get("asks", args.ask);
    if (ask?.state === "thinking" || ask?.state === "ready") await stopAsk(ctx, ask);
  },
});

const askOf = async (ctx: Pick<QueryCtx, "db">, id: Id<"asks">): Promise<Doc<"asks">> =>
  (await ctx.db.get("asks", id)) ?? refuse("That question is gone.");

/** The plan that lives in a world, while it can still be kept. */
async function planOf(ctx: Pick<QueryCtx, "db">, world: string) {
  const agent = (await ctx.db.query("agents").withIndex("by_world", (q) => q.eq("world", world)).first()) ?? refuse("There is no plan in that world.");
  const ask = await askOf(ctx, agent.ask);
  if (ask.state !== "thinking" && ask.state !== "ready") refuse("That plan can no longer be kept.");
  return { ask, agent };
}
