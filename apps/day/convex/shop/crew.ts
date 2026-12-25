// elsewhere-ignore-file: this is about the agents, so none of it is ever inside a copy
import { ConvexError, v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { internalMutation } from "../_generated/server";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { limiter, SHOP_CALLS, SPEND_PER_JOB } from "../limits";
import { EARLIER } from "./recorded";
import { agentsOf } from "./runs";
import { called } from "./tables";
import { TOOLS } from "./tools";

/** The pace of a run that is played again, so that it can be followed. */
const PLAY_MS = 900;

/** The agent in this copy, while somebody waits for it. */
async function atWork(ctx: Pick<QueryCtx, "db">, world: string): Promise<Doc<"shopAgents"> | null> {
  const agent = await ctx.db
    .query("shopAgents")
    .withIndex("by_world", (q) => q.eq("world", world))
    .unique();
  return agent?.state === "working" ? agent : null;
}

/** Written down after every call. Says whether to go on. */
export const did = internalMutation({
  args: { world: v.string(), call: called },
  returns: v.boolean(),
  handler: async (ctx, { world, call }) => {
    const agent = await atWork(ctx, world);
    if (!agent) return false;
    await ctx.db.patch("shopAgents", agent._id, { calls: [...agent.calls, call] });
    return agent.calls.length + 1 < SHOP_CALLS;
  },
});

export const done = internalMutation({
  args: { world: v.string(), said: v.union(v.string(), v.null()), spent: v.number() },
  returns: v.null(),
  handler: async (ctx, { world, said, spent }) => {
    // Scheduled, so that it is tried again when all three do this at the same moment.
    await ctx.scheduler.runAfter(0, internal.shop.crew.giveBack, { unused: SPEND_PER_JOB - spent });
    const agent = await atWork(ctx, world);
    if (agent && !(await playInstead(ctx, agent, said))) await finish(ctx, agent, { said, spent });
    return null;
  },
});
/** A model that never answered does not leave an empty column behind when an earlier run can be shown. Says whether it can. */
async function playInstead(ctx: MutationCtx, agent: Doc<"shopAgents">, said: string | null) {
  const run = await ctx.db.get("shopRuns", agent.run);
  if (said || agent.calls.length || run?.state !== "open" || !EARLIER.some(({ says }) => says === run.says))
    return false;
  await ctx.db.patch("shopAgents", agent._id, { isPlayed: true });
  await ctx.scheduler.runAfter(0, internal.shop.crew.play, { world: agent.world });
  return true;
}
/** One that did nothing and said nothing has failed. One that was cut off has still done what it did. */
const finish = (ctx: MutationCtx, agent: Doc<"shopAgents">, more: { said: string | null; spent?: number }) =>
  ctx.db.patch("shopAgents", agent._id, {
    ...more,
    state: agent.calls.length || more.said ? "done" : "failed",
  });

export const giveBack = internalMutation({
  args: { unused: v.number() },
  handler: async (ctx, { unused }) => {
    if (unused >= 1) await limiter.credit(ctx, "shopSpend", { count: Math.floor(unused) });
  },
});

export const late = internalMutation({
  args: { run: v.id("shopRuns") },
  handler: async (ctx, { run }) => {
    for (const agent of await agentsOf(ctx, { _id: run }))
      if (agent.state === "working" && !agent.isPlayed && !(await playInstead(ctx, agent, null)))
        await finish(ctx, agent, { said: null });
  },
});

/** Plays the next call of an earlier run, in this copy, through the same functions. */
export const play = internalMutation({
  args: { world: v.string(), step: v.optional(v.number()) },
  handler: async (ctx, { world, step = 0 }) => {
    const agent = await atWork(ctx, world);
    const run = agent && (await ctx.db.get("shopRuns", agent.run)),
      shop = agent && (await ctx.db.get("shops", agent.shop));
    if (!run || !shop) return;
    const { calls, said } = EARLIER.find((one) => one.says === run.says)!.runs[agent.index]!;
    const call = calls[step];
    if (!call) return void (await finish(ctx, agent, { said }));
    const says = await ctx
      .runMutation(TOOLS[call.tool]!.run, { ...call.args, visitor: shop.visitor, world })
      .catch(refusalOf);
    await ctx.db.patch("shopAgents", agent._id, { calls: [...agent.calls, { ...call, says }] });
    await ctx.scheduler.runAfter(PLAY_MS, internal.shop.crew.play, { world, step: step + 1 });
  },
});

/** The shop says no in a sentence. Anything else is a fault, and goes on being one. */
export function refusalOf(error: unknown): string {
  if (error instanceof ConvexError && typeof error.data === "string") return error.data;
  throw error;
}
