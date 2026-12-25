// A dream: a copy of a copy, lived three hours ahead and thrown away. Only what it taught us is kept.
//
// Three small steps instead of one big mutation. The levers are pulled in the dream for real. The hours that follow are
// lived in a query, so the live city can tick underneath without ever making a dream start again. And they are lived in
// memory: writing them into a world that is about to close would cost ten times the traffic, for rows nobody can read.
import { EVENING_ENDS, onTimePct, run } from "market-sim";
import type { FunctionReturnType } from "convex/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, internalMutation } from "./_generated/server";
import type { ActionCtx } from "./_generated/server";
import { load } from "./city";
import { agentsOf } from "./desk";
import { internalQuery as cityQuery, worlds } from "./elsewhere";
import { DREAM_MIN } from "./limits";
import { linkId, mix, pulled, stats } from "./schema";
import { byIsle, careOf, score } from "./search";
import type { Evening, Mix } from "./search";
import { pullAll } from "./tools";
import { pack } from "./trace";

export const NTH = ["first", "second", "third", "fourth", "fifth"];
type Lived = { evening: Evening; best: boolean };

/** Live tonight once with this mix. Null when nobody is waiting for the answer any more. */
export async function dream(ctx: ActionCtx, { ask, agent }: { ask: Id<"asks">; agent: Id<"agents"> | null }, mix: Mix): Promise<Lived | null> {
  const who = { ask, agent };
  const asleep: FunctionReturnType<typeof internal.dreams.open> = await ctx.runMutation(internal.dreams.open, { ...who, mix });
  if (!asleep) return null;
  const { world, tried, ...scene } = asleep;
  const lived = await ctx.runQuery(internal.dreams.fastForward, { world, ...scene });
  return ctx.runMutation(internal.dreams.close, { ...who, world, tried, lived });
}

export const open = internalMutation({
  args: { ask: v.id("asks"), agent: v.union(v.id("agents"), v.null()), mix },
  handler: async (ctx, args) => {
    const ask = await ctx.db.get("asks", args.ask);
    const city = ask?.state === "thinking" && (await ctx.db.get("cities", ask.city));
    if (!ask || !city) return null;
    // The evening without a plan starts from the first agent's world, which nobody has touched yet.
    const agent = args.agent ? await ctx.db.get("agents", args.agent) : (await agentsOf(ctx, ask))[0];
    if (!agent) return null;
    const world = await worlds.open(ctx, { name: `Dream ${agent.dreams + 1}`, kind: "dream", from: agent.world, meta: { city: city._id } });
    const tried = await pullAll(ctx, { world, city: city._id, visitor: city.visitor }, args.mix);
    return { world, tried, city: city._id, seed: ask.seed, stormAt: ask.stormAt };
  },
});

const evening = {
  from: v.number(), until: v.number(), legs: v.bytes(), marks: v.bytes(), curve: v.array(stats), stats,
  links: v.array(v.object({ key: linkId, open: v.boolean(), hiredUntil: v.union(v.number(), v.null()) })),
};
const lived = v.object({
  ...evening, rows: v.number(),
  isles: v.record(v.string(), v.object({ done: v.number(), late: v.number(), lost: v.number() })),
});

/** Runs inside the dream: read the city as the dream sees it, and live it. The live city moves by the very same `run`. */
export const fastForward = cityQuery({
  args: { city: v.id("cities"), seed: v.number(), stormAt: v.union(v.number(), v.null()) },
  returns: lived,
  handler: async (ctx, { city, seed, stormAt }) => {
    const row = (await ctx.db.get("cities", city))!;
    const { state, isles, rows: { riders, orders, stalls, links } } = await load(ctx, row);
    const until = Math.min(EVENING_ENDS, row.minute + DREAM_MIN);
    const { trace, stats } = run(state, { until, seed, storyline: { stormAt }, trace: true });
    return {
      from: row.minute, until, ...pack(trace!), curve: trace!.curve, stats, links: state.links, isles: byIsle(trace!.marks),
      rows: 2 + isles.length + riders.length + orders.length + stalls.length + links.length,
    };
  },
});

/** Wake up: write down what was learned and let the dream go. */
export const close = internalMutation({
  args: { ask: v.id("asks"), agent: v.union(v.id("agents"), v.null()), world: v.string(), tried: v.array(pulled), lived },
  handler: async (ctx, args): Promise<Lived | null> => {
    await worlds.discard(ctx, args.world);
    const ask = await ctx.db.get("asks", args.ask);
    if (ask?.state !== "thinking") return null;
    const { rows, isles, ...recorded } = args.lived;
    const evening: Evening = { stats: recorded.stats, onTimePct: onTimePct(recorded.stats), isles: isles as Evening["isles"] };
    const agent = args.agent && (await ctx.db.get("agents", args.agent));
    if (!agent) {
      await ctx.db.patch("asks", ask._id, { baseline: recorded.stats, nothing: recorded.curve, rowsInCity: rows });
      return { evening, best: true };
    }
    const dream = agent.dreams + 1;
    const trace = await ctx.db.insert("traces", { city: ask.city, agent: agent.index, dream, ...recorded });
    const plan = [...agent.inWorld, ...args.tried];
    const mine = score(evening, careOf(agent.index, ask.wish), ask.wish.focus);
    const best = !agent.best || mine > agent.best.score;
    await ctx.db.patch("agents", agent._id, {
      dreams: dream, trace, trying: plan, state: "dreaming", doing: `Living tonight for the ${NTH[dream - 1] ?? "next"} time`,
      ...(best && { best: { mix: plan, trace, stats: recorded.stats, score: mine, rank: score(evening, ask.wish.care, ask.wish.focus) } }),
    });
    return { evening, best };
  },
});

/** First of all, tonight if nobody does anything. Then the agents start. They start even when this goes wrong. */
export const nothing = internalAction({
  args: { ask: v.id("asks") },
  handler: async (ctx, { ask }) => {
    try {
      await dream(ctx, { ask, agent: null }, []);
    } finally {
      await ctx.runMutation(internal.roster.wakeAll, { ask });
    }
  },
});
