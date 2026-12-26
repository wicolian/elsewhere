// "Clean up my customer list." Every agent gets a copy of the shop, and at most one of the copies becomes real.
import { v } from "convex/values";
import type { Clash, MergeResult } from "convex-elsewhere";
import { refuse } from "../access";
import type { Doc } from "../_generated/dataModel";
import { env, query } from "../_generated/server";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { internal } from "../_generated/api";
import { mutation, worlds } from "../elsewhere";
import { atMostForAll, limiter, SHOP_LIFE_MS, SHOP_THINK_MS, SPEND_PER_JOB } from "../limits";
import { all, customer, enter, shopOf, visitor } from "./door";
import type { Writing } from "./door";
import { sendOff } from "./guest";
import { AGENTS, MANNERS } from "./job";
import { leaving } from "./leave";
import { EARLIER } from "./recorded";

const LONGEST = 200;
/** An agent that has said nothing by then is not waited for. */
const LATE_MS = 8_000;

export const start = mutation({
  args: { ...visitor, says: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const shop = await enter(ctx, args.visitor);
    const says = args.says.trim();
    if (says.length < 3 || says.length > LONGEST) refuse(`Say it in 3 to ${LONGEST} letters.`);
    await atMostForAll(ctx, "job", args.visitor, {
      visitor: "That is all the work for this hour.",
      all: "That is all the work we can give out today.",
    });
    const live =
      !!env.AGENT_MODEL && (await limiter.limit(ctx, "shopSpend", { count: AGENTS * SPEND_PER_JOB })).ok;
    if (!live && !EARLIER.some((one) => one.says === says))
      refuse("There is no model to ask right now. The sentences below play an earlier run.");
    const before = await openRun(ctx, shop._id);
    if (before) await closeRun(ctx, before, null);
    await sendOff(ctx, shop._id);

    const mode = live ? ("live" as const) : ("earlier" as const);
    const run = await ctx.db.insert("shopRuns", {
      ...{ shop: shop._id, says, mode, state: "open", at: Date.now() },
    });
    for (const [index, { name }] of MANNERS.entries()) {
      const world = await openCopy(ctx, shop, name);
      const agent = { shop: shop._id, run, index, world, state: "working" as const };
      await ctx.db.insert("shopAgents", { ...agent, calls: [], said: null, spent: 0 });
      if (live)
        await ctx.scheduler.runAfter(0, internal.shop.think.work, { ...{ says, index }, ...args, world });
      else await ctx.scheduler.runAfter(400 * (index + 1), internal.shop.crew.play, { world });
    }
    if (live) await ctx.scheduler.runAfter(SHOP_THINK_MS + LATE_MS, internal.shop.crew.late, { run });
    return null;
  },
});

/** A copy of the whole app. It only opens for the owner of this shop. */
const openCopy = (ctx: MutationCtx, shop: Doc<"shops">, name: string) =>
  worlds.open(ctx, { name, meta: { shop: shop._id }, ttl: SHOP_LIFE_MS });

export const agentsOf = (ctx: Pick<QueryCtx, "db">, { _id }: Pick<Doc<"shopRuns">, "_id">) =>
  ctx.db
    .query("shopAgents")
    .withIndex("by_run", (q) => q.eq("run", _id))
    .collect();

export async function openRun(ctx: Pick<QueryCtx, "db">, shop: Doc<"shops">["_id"]) {
  const last = await ctx.db
    .query("shopRuns")
    .withIndex("by_shop", (q) => q.eq("shop", shop))
    .order("desc")
    .first();
  return last?.state === "open" ? last : null;
}

/** The copies nobody keeps are thrown away. */
export async function closeRun(ctx: MutationCtx, run: Doc<"shopRuns">, kept: string | null) {
  for (const { world } of await agentsOf(ctx, run)) if (world !== kept) await worlds.discard(ctx, world);
  await ctx.db.patch("shopRuns", run._id, { state: kept ? "kept" : "thrown" });
}

/** What the three are doing. Null while nobody is at work. */
export const now = query({
  args: visitor,
  handler: async (ctx, { visitor }) => {
    const shop = await shopOf(ctx, visitor);
    const run = shop && (await openRun(ctx, shop._id));
    if (!run) return null;
    const agents = await agentsOf(ctx, run);
    const played = agents.filter(({ isPlayed }) => run.mode === "earlier" || isPlayed);
    const earlier = played.length ? EARLIER.find(({ says }) => says === run.says) : undefined;
    return {
      says: run.says,
      /** Whose run is played here, when that was, and by which of the three. */
      earlier: earlier
        ? { model: earlier.model, on: earlier.on, by: played.map(({ index }) => MANNERS[index]!.name) }
        : null,
      agents: agents.map(({ index, world, state, calls, said, spent }) => ({
        ...{ name: MANNERS[index]!.name, world, state, said, spent },
        calls: calls.map(({ tool, args, says }) => ({ tool, args, says })),
      })),
    };
  },
});

/** Whether a model is there, and who did the sentences on the page earlier. */
export const model = query({
  args: {},
  handler: async () => ({
    live: !!env.AGENT_MODEL,
    earlier: EARLIER[0] ? { model: EARLIER[0].model, on: EARLIER[0].on } : null,
  }),
});

/** Make a copy real: its rows and everything it holds, in this one transaction. */
export const keep = mutation({
  args: {
    ...visitor,
    world: v.string(),
    settle: v.optional(v.union(v.literal("reality"), v.literal("world"))),
    /** What the agent did and you do not want. */
    without: v.optional(leaving),
  },
  handler: async (ctx, { visitor, world, settle, without }) => {
    const { shop, run, asOf } = await copyOf(ctx, visitor, world);
    if (without?.length) await ctx.runMutation(internal.shop.leave.out, { visitor, what: without, world });
    // #region merge
    const merged = await worlds.merge(ctx, world, { settle: () => settle });
    // #endregion
    if (!merged.ok)
      return { ok: false as const, clashes: merged.clashes.length, about: about(merged.clashes) };
    await closeRun(ctx, run, world);
    return await nowReal(ctx, shop, asOf, merged);
  },
});

/** What just became real, together with what came in since the copy was made. */
export async function nowReal(
  ctx: Writing,
  shop: Doc<"shops">,
  asOf: number,
  merged: Extract<MergeResult, { ok: true }>,
) {
  const came = (await all(ctx, "shopOrders", shop._id)).filter(({ _creationTime }) => _creationTime > asOf);
  // Who ordered in the meantime may be gone now. Whoever orders is a customer, and what somebody who is one with
  // another customer orders goes to that one.
  const stay: string[] = [];
  for (const order of came) {
    const { _id, name, removed, into } = await customer(ctx, shop._id, order.customer);
    if (into !== null) await ctx.db.patch("shopOrders", order._id, { customer: into });
    else if (removed !== null) {
      await ctx.db.patch("shopCustomers", _id, { removed: null });
      stay.push(name);
    }
  }
  // What was taken back in the copy is not on its way, so count what is.
  const waiting = [...(await all(ctx, "shopMails", shop._id)), ...(await all(ctx, "shopRefunds", shop._id))];
  return {
    ok: true as const,
    changed: merged.added + merged.changed + merged.removed,
    sent: Math.min(merged.sent, waiting.filter(({ state }) => state === "held").length),
    came: came.map(({ no }) => no),
    stay,
  };
}
export const about = (clashes: Clash[]) => [...new Set(clashes.map(({ field }) => field ?? "customer"))];

/** Throw all three away. It never happened. */
export const throwAway = mutation({
  args: visitor,
  returns: v.null(),
  handler: async (ctx, { visitor }) => {
    const run = await openRun(ctx, (await enter(ctx, visitor))._id);
    if (run) await closeRun(ctx, run, null);
    return null;
  },
});

async function copyOf(ctx: MutationCtx, visitor: string, world: string) {
  const shop = await enter(ctx, visitor);
  const run = await openRun(ctx, shop._id);
  const agent = run && (await agentsOf(ctx, run)).find((one) => one.world === world);
  const copy = agent && (await worlds.get(ctx, world));
  if (!run || !copy) refuse("This copy is not there any more.");
  if (agent.state === "working") refuse("This agent is still at work.");
  return { shop, run, asOf: copy.asOf };
}
