// What the agents' loop reads and writes. An agent whose ask is over finds nothing here and stops.
import { v } from "convex/values";
import { clock, FERRIES, HOME_BY_ID, ISLES, onTimePct, stats } from "market-sim";
import type { FerryId, IsleId } from "market-sim";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, internalQuery } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { load } from "./city";
import { agentsOf } from "./desk";
import { internalQuery as cityQuery, worlds } from "./elsewhere";
import { limiter } from "./limits";
import { mix, pulled } from "./schema";
import { sameLever, TEMPERS } from "./search";
import type { Mix } from "./search";
import { pullAll } from "./tools";

/** The agent, while somebody still waits for it. */
async function busyAgent(ctx: Pick<QueryCtx, "db">, id: Id<"agents">): Promise<{ agent: Doc<"agents">; ask: Doc<"asks"> } | null> {
  const agent = await ctx.db.get("agents", id);
  const ask = agent && (await ctx.db.get("asks", agent.ask));
  return ask?.state === "thinking" && agent!.state !== "failed" ? { agent: agent!, ask } : null;
}
const agentArg = { agent: v.id("agents") };

export const wakeAll = internalMutation({
  args: { ask: v.id("asks") },
  handler: async (ctx, args) => {
    const ask = await ctx.db.get("asks", args.ask);
    // Also when the ask was stopped meanwhile: then each agent only gives its money back.
    if (!ask) return;
    for (const { _id: agent } of await agentsOf(ctx, ask)) await ctx.scheduler.runAfter(0, internal.agents.work, { agent });
  },
});

/** Everything an agent has to know to start. */
export const job = internalQuery({
  args: agentArg,
  handler: async (ctx, args) => {
    const found = await busyAgent(ctx, args.agent);
    const city = found && (await ctx.db.get("cities", found.ask.city));
    if (!city) return null;
    const { agent, ask } = found;
    return {
      agent: agent._id, ask: ask._id, city: city._id, visitor: city.visitor, world: agent.world, index: agent.index,
      mode: ask.mode, question: ask.question, wish: ask.wish, minute: city.minute,
    };
  },
});

export const tell = internalMutation({
  args: { ...agentArg, doing: v.string() },
  handler: async (ctx, { agent, doing }) => {
    if (await busyAgent(ctx, agent)) await ctx.db.patch("agents", agent, { state: "dreaming", doing });
  },
});

/** A lever was pulled in the agent's world. The same lever again replaces the first, as it does in the city. */
export const did = internalMutation({
  args: { ...agentArg, pull: pulled },
  handler: async (ctx, args) => {
    const found = await busyAgent(ctx, args.agent);
    if (!found) return;
    const inWorld = [...found.agent.inWorld.filter((one) => !sameLever(one, args.pull)), args.pull];
    await ctx.db.patch("agents", args.agent, { inWorld, trying: inWorld, state: "acting", doing: `Trying this: ${args.pull.says}` });
  },
});

/** A world costs nothing to open, so undoing everything is simply a new one. */
async function freshWorld(ctx: MutationCtx, agent: Doc<"agents">): Promise<string> {
  await worlds.discard(ctx, agent.world);
  return worlds.open(ctx, { name: TEMPERS[agent.index]!.name, meta: { city: agent.city } });
}
export const startOver = internalMutation({
  args: agentArg,
  handler: async (ctx, args): Promise<string | null> => {
    const found = await busyAgent(ctx, args.agent);
    if (!found) return null;
    const world = await freshWorld(ctx, found.agent);
    await ctx.db.patch("agents", args.agent, { world, inWorld: [], trying: [], state: "acting", doing: "Starting over with a clean city" });
    return world;
  },
});

/** The best plan any other agent has found so far. */
export const leader = internalQuery({
  args: agentArg,
  handler: async (ctx, args): Promise<Mix | null> => {
    const found = await busyAgent(ctx, args.agent);
    if (!found) return null;
    const others = (await agentsOf(ctx, found.ask)).filter(({ _id, best }) => best && _id !== args.agent);
    others.sort((a, b) => b.best!.rank - a.best!.rank);
    return others[0]?.best?.mix.map(({ name, args }) => ({ name, args })) ?? null;
  },
});

/** Leave exactly this mix in the agent's world, because that world is what a merge makes real. */
export const decide = internalMutation({
  args: { ...agentArg, plan: mix },
  handler: async (ctx, args): Promise<true | null> => {
    const found = await busyAgent(ctx, args.agent);
    const city = found && (await ctx.db.get("cities", found.agent.city));
    if (!city || !found.agent.best) return null;
    const { agent, ask } = found;
    const { best } = agent;
    let { world, inWorld } = agent;
    if (JSON.stringify(inWorld.map(({ name, args }) => [name, args])) !== JSON.stringify(args.plan.map(({ name, args }) => [name, args]))) {
      if (inWorld.length) world = await freshWorld(ctx, agent);
      inWorld = await pullAll(ctx, { world, city: city._id, visitor: city.visitor }, args.plan);
    }
    // From here on the plan is what really is in the world, not what was meant to be.
    await ctx.db.patch("agents", args.agent, {
      world, inWorld, trying: inWorld, state: "done", best: { ...best!, mix: inWorld }, doing: `Best evening: ${onTimePct(best!.stats)} percent on time`,
    });
    await ctx.scheduler.runAfter(0, internal.roster.ready, { ask: ask._id });
    return true;
  },
});

export const fail = internalMutation({
  args: { ...agentArg, why: v.string() },
  handler: async (ctx, { agent, why }) => {
    const found = await busyAgent(ctx, agent);
    if (!found) return;
    await ctx.db.patch("agents", agent, { state: "failed", doing: why });
    await ctx.scheduler.runAfter(0, internal.roster.ready, { ask: found.ask._id });
  },
});

/**
 * The ask is ready to choose from once no agent is still at work. A step of its own, because it reads all eight agents:
 * inside `decide` every dream of a neighbour would make a whole plan start again.
 */
export const ready = internalMutation({
  args: { ask: v.id("asks") },
  handler: async (ctx, args) => {
    const ask = await ctx.db.get("asks", args.ask);
    if (ask?.state !== "thinking") return;
    const busy = (await agentsOf(ctx, ask)).some(({ state }) => state !== "done" && state !== "failed");
    if (!busy) await ctx.db.patch("asks", ask._id, { state: "ready" });
  },
});

export const wanted = internalQuery({
  args: agentArg,
  handler: async (ctx, { agent }) => !!(await busyAgent(ctx, agent)),
});

/** What an agent did not spend goes back into the day's budget. */
export const giveBack = internalMutation({
  args: { ...agentArg, unused: v.number() },
  handler: async (ctx, { agent, unused }) => {
    const row = await ctx.db.get("agents", agent);
    const ask = row && (await ctx.db.get("asks", row.ask));
    if (ask?.mode === "ai" && unused >= 1) await limiter.credit(ctx, "modelSpend", { count: Math.floor(unused) });
  },
});

/** The city in a few lines, read through the agent's world. */
export const look = cityQuery({
  args: { city: v.id("cities") },
  returns: v.string(),
  handler: async (ctx, { city }) => {
    const row = (await ctx.db.get("cities", city))!;
    const { state } = await load(ctx, row);
    const { rules, riders, orders, links } = state;
    const now = stats(state);
    const isles = (Object.keys(ISLES) as IsleId[]).map((isle) => {
      const waiting = orders.filter((order) => HOME_BY_ID.get(order.home)!.isle === isle);
      const late = waiting.filter((order) => order.promisedAt < row.minute).length;
      return `${ISLES[isle].name} (${isle}): ${waiting.length} orders waiting, ${late} of them late, fee ${rules.fee[isle]}, promise ${rules.promise[isle]} minutes, ${riders.filter((rider) => rider.base === isle).length} riders based there`;
    });
    const ferries = links.filter((link) => link.key in FERRIES).map((link) => `${FERRIES[link.key as FerryId].name} ${link.open ? "running" : "not hired"}`);
    return [
      `It is ${clock(row.minute)}, minute ${Math.floor(row.minute)}. ${row.storm ? `A storm broke the Long Bridge, the short way to Kilnhill, until ${clock(row.storm.until)}.` : "No storm so far."}`,
      `So far: ${now.onTime} on time, ${now.late} late, ${now.lost} lost, ${now.angry} angry, ${now.cash} coins. ${riders.length} riders, those based on slipway roam. ${rules.batch} order per trip, pick rule ${rules.pick}.`,
      ...isles, `${ferries.join(", ")}.`,
    ].join("\n");
  },
});
