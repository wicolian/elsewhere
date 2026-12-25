// A dream: a copy of a copy, lived three hours ahead and thrown away. Only what it taught us is kept.
import { EVENING_ENDS, onTimePct, run } from "market-sim";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation as deskMutation } from "./_generated/server";
import { load, saveTime } from "./city";
import { internalMutation, worlds } from "./elsewhere";
import { DREAM_MIN } from "./limits";
import { linkId, mix, stats } from "./schema";
import { byIsle, careOf, score } from "./search";
import type { Evening } from "./search";
import { TOOLS } from "./tools";
import { pack } from "./trace";

/** Live tonight once. `mix` is pulled inside the dream first, so an agent can try a plan without deciding on it. */
export const live = deskMutation({
  args: { ask: v.id("asks"), agent: v.union(v.id("agents"), v.null()), mix },
  handler: async (ctx, args): Promise<{ evening: Evening; pulled: number; best: boolean } | null> => {
    const ask = await ctx.db.get("asks", args.ask);
    const agent = args.agent && (await ctx.db.get("agents", args.agent));
    const city = ask && (await ctx.db.get("cities", ask.city));
    if (!ask || !city || ask.state !== "thinking") return null;

    const dream = (agent?.dreams ?? 0) + 1;
    const world = await worlds.open(ctx, {
      name: `Dream ${dream}`, kind: "dream", meta: { city: city._id }, ...(agent && { from: agent.world }),
    });
    const tried = [];
    for (const { name, args: given } of args.mix) {
      try {
        const says = await ctx.runMutation(TOOLS[name]!, { world, city: city._id, visitor: city.visitor, ...given });
        tried.push({ name, args: given, says });
      } catch (error) {
        // The market said no, for example because nobody is waiting on that isle. The rest of the plan still counts.
        if (!(error instanceof ConvexError)) throw error;
      }
    }
    const { rows, isles, ...lived } = await ctx.runMutation(internal.dreams.fastForward, { world, city: city._id, seed: ask.seed, stormAt: ask.stormAt });
    await worlds.discard(ctx, world);

    const evening: Evening = { stats: lived.stats, onTimePct: onTimePct(lived.stats), isles };
    const trace = await ctx.db.insert("traces", { city: city._id, agent: agent?.index ?? null, dream, ...lived });
    if (!agent) {
      await ctx.db.patch("asks", ask._id, { baseline: lived.stats, rowsInCity: rows });
      return { evening, pulled: tried.length, best: true };
    }
    const plan = [...agent.inWorld, ...tried];
    const mine = score(evening, careOf(agent.index, ask.wish), ask.wish.focus);
    const best = !agent.best || mine > agent.best.score;
    await ctx.db.patch("agents", agent._id, {
      dreams: dream, trace, trying: plan,
      ...(best && { best: { mix: plan, trace, stats: lived.stats, score: mine, rank: score(evening, ask.wish.care, ask.wish.focus) } }),
    });
    return { evening, pulled: tried.length, best };
  },
});

/** Runs inside the dream: read the city, live it, write it back. The live city moves with the very same three steps. */
export const fastForward = internalMutation({
  args: { city: v.id("cities"), seed: v.number(), stormAt: v.union(v.number(), v.null()) },
  returns: v.object({
    from: v.number(), until: v.number(), legs: v.bytes(), marks: v.bytes(), curve: v.array(stats), stats,
    links: v.array(v.object({ key: linkId, open: v.boolean(), hiredUntil: v.union(v.number(), v.null()) })),
    rows: v.number(), isles: v.record(v.string(), v.object({ done: v.number(), late: v.number(), lost: v.number() })),
  }),
  handler: async (ctx, { city, seed, stormAt }) => {
    if (ctx.world?.kind !== "dream") throw new Error("Only a dream may be fast-forwarded");
    const row = (await ctx.db.get("cities", city))!;
    const before = await load(ctx, row);
    const until = Math.min(EVENING_ENDS, row.minute + DREAM_MIN);
    const { state, trace, stats } = run(before.state, { until, seed, storyline: { stormAt }, trace: true });
    await saveTime(ctx, before, state, { realAt: ctx.now(), awake: false });
    const { riders, orders, stalls, links } = before.rows;
    return {
      from: row.minute, until, ...pack(trace!), curve: trace!.curve, stats, links: before.state.links, isles: byIsle(trace!.marks),
      rows: 2 + before.isles.length + riders.length + orders.length + stalls.length + links.length,
    };
  },
});
