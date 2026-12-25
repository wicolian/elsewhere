// The eight at work. Each has a copy of the day and a lease on its job. This file is about the job. What a lever does to
// the copy is in `levers.ts`, and `ask.ts` is what a person sees of it all.
import { plan, problems, TEMPERS } from "day-rules";
import type { Day } from "day-rules";
import { v } from "convex/values";
import type { Infer } from "convex/values";
import { newToken } from "./access";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, internalQuery as rawQuery } from "./_generated/server";
import { tellDay } from "./brief";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { agentsOf } from "./desk";
import { internalQuery, worlds } from "./elsewhere";
import { atMost, LEVERS_PER_STEP, limiter, SPEND_PER_RUN, STEP_MS } from "./limits";
import { load, shapeOf } from "./rows";
import { outcome, pulled } from "./schema";

const lease = { agent: v.id("agents"), lease: v.string() };
type Lease = { agent: Id<"agents">; lease: string };
export type Pull = Infer<typeof pulled>;
/** How often the rules may start again when a plan of theirs is refused halfway. */
const PLANS = 3;

export const temperOf = (agent: Pick<Doc<"agents">, "index">) => TEMPERS[agent.index]!;

/** The agent, while somebody still waits for it and nobody else has taken over its job. */
export async function atWork(ctx: Pick<QueryCtx, "db">, given: Lease): Promise<Doc<"agents"> | null> {
  const agent = await ctx.db.get("agents", given.agent);
  if (agent?.state !== "working" || agent.lease !== given.lease) return null;
  return (await ctx.db.get("asks", agent.ask))?.state === "working" ? agent : null;
}

/** The day in an agent's copy. */
export const dayIn = internalQuery({
  args: { day: v.id("days") },
  handler: async (ctx, { day }): Promise<Day> => load(ctx, (await ctx.db.get("days", day))!),
});

export const openCopy = (ctx: MutationCtx, day: Id<"days">, index: number) =>
  worlds.open(ctx, { name: TEMPERS[index]!.name, meta: { day } });

type Pulled = { says: string[]; refused: string | null; outcome: Doc<"agents">["outcome"]; doing: string };
/** Levers pulled by an agent in its own copy. The copy and the day come from its row, never from what it says. */
export async function pullFor(ctx: MutationCtx, agent: Doc<"agents">, pulls: Pull[]): Promise<Pulled> {
  const { says, refused, outcome }: Omit<Pulled, "doing"> = await ctx.runMutation(internal.levers.byCrew, { world: agent.world, day: agent.day, pulls });
  return { refused, outcome: outcome ?? agent.outcome, doing: says.at(-1) ?? agent.doing, says };
}

/** Follow the rules, two levers at a time, so that the change can be followed on the screen. */
export const step = internalMutation({
  args: lease,
  handler: async (ctx, args) => {
    const agent = await atWork(ctx, args);
    if (!agent) return;
    let { todo, plans } = agent;
    if (!todo) {
      const day: Day = await ctx.runQuery(internal.crew.dayIn, { world: agent.world, day: agent.day });
      todo = problems(day).length ? (plan(day, temperOf(agent).key).pulls as Pull[]) : [];
      plans++;
    }
    if (!todo.length) return void (await finish(ctx, agent));
    const { refused, outcome, doing } = await pullFor(ctx, agent, todo.slice(0, LEVERS_PER_STEP));
    const rest = todo.slice(LEVERS_PER_STEP);
    const now = { ...agent, outcome, doing };
    if (refused ? plans >= PLANS : !rest.length) return void (await finish(ctx, now));
    // After a refusal the day has moved on under the plan. Look again and make a new one from here.
    await ctx.db.patch("agents", agent._id, { outcome, doing, plans, todo: refused ? null : rest });
    await ctx.scheduler.runAfter(STEP_MS, internal.crew.step, args);
  },
});

/** What every agent of an ask has to know to start thinking. */
export const briefs = rawQuery({
  args: { ask: v.id("asks") },
  handler: async (ctx, { ask }) => {
    const agents = (await agentsOf(ctx, ask)).filter(({ state, mode }) => state === "working" && mode === "ai");
    const row = agents[0] && (await ctx.db.get("days", agents[0].day));
    if (!row) return [];
    const day = tellDay(await load(ctx, row));
    return agents.map((agent) => ({ agent: agent._id, lease: agent.lease, brief: temperOf(agent).brief, day }));
  },
});

/** A model wants to pull a lever. It only says which one and how. Where that happens is on the agent's row. */
export const tryLever = internalMutation({
  args: { ...lease, pull: pulled },
  returns: v.object({ says: v.string(), works: v.boolean() }),
  handler: async (ctx, { pull, ...given }) => {
    const agent = await atWork(ctx, given);
    if (!agent) return { says: "Nobody is waiting for this plan any more. Stop.", works: true };
    const { says, refused, outcome, doing } = await pullFor(ctx, agent, [pull]);
    await ctx.db.patch("agents", agent._id, { outcome, doing });
    const left = outcome?.problems ?? [];
    const works = outcome !== null && left.length === 0;
    return { says: `${refused ?? says[0]} ${works ? "No problems left. The day works." : `Problems left: ${left.join(" ") || "the same as before."}`}`, works };
  },
});

/** The model has said what it had to say. If the day does not work yet, the rules finish it in the same copy. */
export const thought = internalMutation({
  args: { ...lease, spent: v.number() },
  handler: async (ctx, { spent, ...given }) => {
    // Scheduled, so that it is tried again when all eight do this at the same moment.
    await ctx.scheduler.runAfter(0, internal.crew.giveBack, { unused: SPEND_PER_RUN - spent });
    const agent = await atWork(ctx, given);
    if (!agent) return;
    if (agent.outcome && !agent.outcome.problems.length) await finish(ctx, agent);
    else await handToRules(ctx, agent);
  },
});
/** What an agent did not spend goes back into the day's budget. */
export const giveBack = internalMutation({
  args: { unused: v.number() },
  handler: async (ctx, { unused }) => {
    if (unused >= 1) await limiter.credit(ctx, "modelSpend", { count: Math.floor(unused) });
  },
});

/** What a lever you pulled yourself in a copy came to. Part of the same transaction, so the desk always tells what is in the copy. */
export const noted = internalMutation({
  args: { world: v.string(), doing: v.string(), outcome },
  handler: async (ctx, { world, ...news }) => {
    const agent = await agentIn(ctx, world);
    if (agent) await ctx.db.patch("agents", agent._id, news);
  },
});
export const reword = internalMutation({
  args: { world: v.string(), to: v.string(), text: v.string() },
  handler: async (ctx, { world, to, text }) => {
    const agent = await agentIn(ctx, world);
    if (!agent?.outcome) return;
    const letters = agent.outcome.letters.map((letter) => (letter.to === to ? { ...letter, text } : letter));
    await ctx.db.patch("agents", agent._id, { outcome: { ...agent.outcome, letters } });
  },
});
export const agentIn = (ctx: Pick<QueryCtx, "db">, world: string) =>
  ctx.db.query("agents").withIndex("by_world", (q) => q.eq("world", world)).unique();

/** Your own levers have a limit too, for real and in a plan. A copy cannot count, so it asks here. */
export const slowDown = internalMutation({
  args: { day: v.id("days"), world: v.union(v.string(), v.null()) },
  handler: (ctx, { day }) => atMost(ctx, "changePerDay", day, "That is a lot of changes at once. Wait a few seconds."),
});

async function finish(ctx: MutationCtx, { _id, ask, outcome, doing }: Doc<"agents">) {
  await ctx.db.patch("agents", _id, { state: outcome ? "done" : "failed", todo: null, outcome, doing: outcome ? doing : "Found nothing to change" });
  await ctx.scheduler.runAfter(0, internal.crew.ready, { ask });
}

/** From here on the rules do this agent's job, in the copy as it stands. */
export async function handToRules(ctx: MutationCtx, agent: Doc<"agents">) {
  const taken = { agent: agent._id, lease: newToken() };
  await ctx.db.patch("agents", agent._id, { lease: taken.lease, mode: "rules", fixedByRules: agent.mode === "ai", state: "working", todo: null });
  await ctx.scheduler.runAfter(0, internal.crew.step, taken);
}

/**
 * Nobody is at work any more, so compare. A step of its own, because it reads all eight agents: inside `finish` every
 * lever of a neighbour would make it start again.
 */
export const ready = internalMutation({
  args: { ask: v.id("asks") },
  handler: async (ctx, args) => {
    const ask = await ctx.db.get("asks", args.ask);
    if (ask?.state !== "working") return;
    const agents = await agentsOf(ctx, ask._id);
    if (agents.some(({ state }) => state === "working")) return;

    const taken = new Set<string>();
    const twins = agents.filter(({ outcome }) => outcome && (taken.has(outcome.shape) || !taken.add(outcome.shape)));
    const asked = await Promise.all(twins.filter(({ again }) => again === 0).map((twin) => differ(ctx, twin, taken)));
    if (asked.some(Boolean)) return;

    const order = agents.filter(({ state, outcome }) => state === "done" && outcome)
      .sort((a, b) => +b.outcome!.measure.keptBig - +a.outcome!.measure.keptBig || worth(b) - worth(a) || a.index - b.index);
    for (const [place, { _id }] of order.entries()) await ctx.db.patch("agents", _id, { rank: place + 1 });
    await ctx.db.patch("asks", ask._id, { state: "ready", readyAt: Date.now() });
  },
});

/** How good a day is to whoever lives it, whatever the temper of the agent that made it. */
function worth({ outcome }: Doc<"agents">): number {
  const { problems, kept, moved, dropped, later, asks, slack } = outcome!.measure;
  return -100 * problems + 3 * kept - moved - 4 * dropped - 2 * later - 1.5 * asks.length + Math.min(slack, 30) / 15;
}

/** Somebody has this very day already. The rules make another one, in a new copy, with whatever temper gives a new shape. */
async function differ(ctx: MutationCtx, twin: Doc<"agents">, taken: Set<string>): Promise<boolean> {
  const real = await load(ctx, (await ctx.db.get("days", twin.day))!);
  const own = temperOf(twin);
  for (const temper of [own, ...TEMPERS.filter((one) => one !== own)]) {
    const { pulls, day } = plan(real, temper.key);
    const shape = shapeOf(day);
    if (taken.has(shape) || !pulls.length) continue;
    taken.add(shape);
    await worlds.discard(ctx, twin.world);
    const world = await openCopy(ctx, twin.day, twin.index);
    const next = { agent: twin._id, lease: newToken() };
    await ctx.db.patch("agents", twin._id, {
      world, lease: next.lease, mode: "rules", fixedByRules: twin.mode === "ai", state: "working", again: twin.again + 1,
      doing: "Another plan is the same, so making a different one", todo: pulls as Pull[], outcome: null,
    });
    await ctx.scheduler.runAfter(0, internal.crew.step, next);
    return true;
  }
  return false;
}
