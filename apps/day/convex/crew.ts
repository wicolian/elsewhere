// The eight at work. Each has a copy of the day and a lease on its job. This file is about the job. What a lever does to
// the copy is in `levers.ts`, and `ask.ts` is what a person sees of it all.
import { plan, problems, promise, TEMPERS } from "day-rules";
import type { Day } from "day-rules";
import { v } from "convex/values";
import type { Infer } from "convex/values";
import { newToken } from "./access";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, internalQuery as rawQuery } from "./_generated/server";
import { tellDay, tellOthers } from "./brief";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { agentsOf, contactsIn, isOpen, saidNoToday, toPlan } from "./desk";
import { internalQuery, worlds } from "./elsewhere";
import { ASK_LIFE_MS, atMost, LEVERS_PER_STEP, limiter, RULES_MS, SPEND_PER_RUN, STEP_MS } from "./limits";
import { wake } from "./phones";
import { load } from "./rows";
import { shapeOf } from "./same";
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
  worlds.open(ctx, { name: TEMPERS[index]!.name, meta: { day }, ttl: 2 * ASK_LIFE_MS });

/** What not to hand to somebody. Null is everything. */
type No = { who: string; titles: string[] | null };
/** Who said no to what before, and who said no today. A model is not told, only that it has to ask somebody else. */
async function noes(ctx: QueryCtx, id: Id<"days">): Promise<No[]> {
  const day = (await ctx.db.get("days", id))!;
  const [contacts, today] = await Promise.all([contactsIn(ctx, day), saidNoToday(ctx, day)]);
  return [
    ...contacts.map(({ key, contact }) => ({ who: key, titles: contact.saidNo })),
    ...[...today].map((who) => ({ who, titles: null })),
  ];
}

type Pulled = { told: { says: string; done: boolean }[]; outcome: Doc<"agents">["outcome"]; doing: string };
/** Levers pulled by an agent in its own copy. The copy and the day come from its row, never from what it says. */
export async function pullFor(
  ctx: MutationCtx,
  agent: Doc<"agents">,
  pulls: Pull[],
  strict: boolean,
  not: No[] = [],
): Promise<Pulled> {
  const { told, outcome }: Omit<Pulled, "doing"> = await ctx.runMutation(internal.levers.byCrew, {
    world: agent.world,
    day: agent.day,
    pulls,
    strict,
    not,
  });
  return {
    told,
    outcome: outcome ?? agent.outcome,
    doing: told.findLast(({ done }) => done)?.says ?? agent.doing,
  };
}

/** Follow the rules, a few levers at a time, so that the change can be followed on the screen. */
// elsewhere-ignore: the desk is about plans, so none of it is ever inside one
export const step = internalMutation({
  args: lease,
  handler: async (ctx, args) => {
    const agent = await atWork(ctx, args);
    if (!agent) return;
    let { todo, plans } = agent;
    if (!todo) {
      const day: Day = await ctx.runQuery(internal.crew.dayIn, { world: agent.world, day: agent.day });
      todo = problems(day).length
        ? (plan(await toPlan(ctx, (await ctx.db.get("days", agent.day))!, day), temperOf(agent).key)
            .pulls as Pull[])
        : [];
      plans++;
    }
    // Nothing they know helps here. What is still broken is worth telling all the same.
    if (!todo.length) return void (await finish(ctx, { ...agent, ...(await pullFor(ctx, agent, [], true)) }));
    const { told, outcome, doing } = await pullFor(ctx, agent, todo.slice(0, LEVERS_PER_STEP), true);
    const refused = told.some(({ done }) => !done);
    const rest = todo.slice(LEVERS_PER_STEP);
    const now = { ...agent, outcome, doing };
    // What a model did before may not fit any more. Then the rules go on from here, as they do for a live one.
    if (agent.mode === "replay" && (refused || (!rest.length && outcome?.problems.length)))
      return void (await handToRules(ctx, now));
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
    const all = await agentsOf(ctx, ask);
    const agents = all.filter(({ state, mode }) => state === "working" && mode === "ai");
    const row = agents[0] && (await ctx.db.get("days", agents[0].day));
    if (!row) return [];
    const day = tellDay(await load(ctx, row));
    const others = all
      .filter(({ state }) => state === "done")
      .map(({ outcome }) => outcome!.changes.map(({ says }) => says));
    return agents.map((agent) => ({
      agent: agent._id,
      lease: agent.lease,
      brief: temperOf(agent).brief,
      day: agent.again ? `${day}\n\n${tellOthers(others)}` : day,
    }));
  },
});

/** A model wants to pull levers. It only says which and how. Where that happens is on the agent's row. */
// elsewhere-ignore: the desk is about plans, so none of it is ever inside one
export const tryLevers = internalMutation({
  args: { ...lease, pulls: v.array(pulled) },
  returns: v.object({ says: v.array(v.string()), works: v.boolean() }),
  handler: async (ctx, { pulls, ...given }) => {
    const agent = await atWork(ctx, given);
    if (!agent)
      return { says: pulls.map(() => "Nobody is waiting for this plan any more. Stop."), works: true };
    const { told, outcome, doing } = await pullFor(ctx, agent, pulls, false, await noes(ctx, agent.day));
    await ctx.db.patch("agents", agent._id, { outcome, doing });
    const left = outcome?.problems ?? [];
    const works = outcome !== null && left.length === 0;
    const now = works
      ? "No problems left. The day works."
      : `Problems left after all of this: ${left.join(" ") || "the same as before."}`;
    return { says: told.map(({ says }, i) => (i === told.length - 1 ? `${says} ${now}` : says)), works };
  },
});

/** The model has said what it had to say. If the day does not work yet, the rules finish it in the same copy. */
// elsewhere-ignore: the desk is about plans, so none of it is ever inside one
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
// elsewhere-ignore: the desk is about plans, so none of it is ever inside one
export const giveBack = internalMutation({
  args: { unused: v.number() },
  handler: async (ctx, { unused }) => {
    if (unused >= 1) await limiter.credit(ctx, "modelSpend", { count: Math.floor(unused) });
  },
});

/** What a lever you pulled yourself in a copy came to. Part of the same transaction, so the desk always tells what is in the copy. */
// elsewhere-ignore: the desk is about plans, so none of it is ever inside one
export const noted = internalMutation({
  args: { world: v.string(), doing: v.string(), outcome },
  handler: async (ctx, { world, ...news }) => {
    const agent = await agentIn(ctx, world);
    if (agent) await ctx.db.patch("agents", agent._id, news);
  },
});
// elsewhere-ignore: the desk is about plans, so none of it is ever inside one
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
  ctx.db
    .query("agents")
    .withIndex("by_world", (q) => q.eq("world", world))
    .unique();

/** Your own levers have a limit too, for real and in a plan. A copy cannot count, so it asks here. */
// elsewhere-ignore: the desk is about plans, so none of it is ever inside one
export const slowDown = internalMutation({
  args: { day: v.id("days"), world: v.union(v.string(), v.null()) },
  handler: (ctx, { day }) => atMost(ctx, "changePerDay", day, "That is a lot of changes at once."),
});

export async function finish(ctx: MutationCtx, { _id, ask, outcome, doing }: Doc<"agents">) {
  await ctx.db.patch("agents", _id, {
    state: outcome ? "done" : "failed",
    todo: null,
    outcome,
    doing: outcome ? doing : "Found nothing to change",
  });
  await ctx.scheduler.runAfter(0, internal.crew.ready, { ask });
}

/** From here on the rules do this agent's job, in the copy as it stands. */
export async function handToRules(ctx: MutationCtx, agent: Doc<"agents">) {
  const taken = { agent: agent._id, lease: newToken() };
  const { outcome, doing, plans } = agent;
  await ctx.db.patch("agents", agent._id, {
    outcome,
    doing,
    plans,
    lease: taken.lease,
    mode: "rules",
    fixedByRules: agent.fixedByRules || agent.mode !== "rules",
    state: "working",
    todo: null,
  });
  await ctx.scheduler.runAfter(0, internal.crew.step, taken);
}

/** The real day has moved on, because somebody answered or you changed it. Bring one plan up to date, and mend what broke. */
// elsewhere-ignore: the desk is about plans, so none of it is ever inside one
export const catchUp = internalMutation({
  args: { agent: v.id("agents") },
  handler: async (ctx, args) => {
    const agent = await ctx.db.get("agents", args.agent);
    const ask = agent && (await ctx.db.get("asks", agent.ask));
    if (!agent || !ask || !isOpen(ask)) return;
    await worlds.refresh(ctx, agent.world);
    // Still at it: a plan the rules made for the day before is no good any more, and a model hears it from the next lever.
    if (agent.state === "working") return void (await ctx.db.patch("agents", agent._id, { todo: null }));
    const { outcome } = await pullFor(ctx, agent, [], true);
    if (!outcome?.problems.length) return void (await ctx.db.patch("agents", agent._id, { outcome }));
    await handToRules(ctx, {
      ...agent,
      outcome,
      plans: 0,
      doing: "The day has changed, so changing this plan",
    });
    if (ask.state === "working") return;
    await ctx.db.patch("asks", ask._id, { state: "working" });
    await ctx.scheduler.runAfter(RULES_MS, internal.ask.hurry, { ask: ask._id, last: true });
  },
});

/**
 * Nobody is at work any more, so compare. A step of its own, because it reads all eight agents: inside `finish` every
 * lever of a neighbour would make it start again.
 */
// elsewhere-ignore: the desk is about plans, so none of it is ever inside one
export const ready = internalMutation({
  args: { ask: v.id("asks") },
  handler: async (ctx, args) => {
    const ask = await ctx.db.get("asks", args.ask);
    if (ask?.state !== "working") return;
    const agents = await agentsOf(ctx, ask._id);
    if (agents.some(({ state }) => state === "working")) return;

    const taken = new Set<string>();
    const twins = agents.filter(
      ({ outcome }) => outcome && (taken.has(outcome.shape) || !taken.add(outcome.shape)),
    );
    // One `Day` for all of them: the rules make their eight plans once for each day they are handed.
    const row = (await ctx.db.get("days", ask.day))!,
      real = await toPlan(ctx, row, await load(ctx, row));
    let different = false,
      thinking = false;
    for (const twin of twins) {
      if (
        twin.again === 0 &&
        twin.mode === "ai" &&
        (await limiter.limit(ctx, "modelSpend", { count: SPEND_PER_RUN })).ok
      ) {
        await startOver(ctx, twin, { mode: "ai", todo: null });
        different = thinking = true;
      } else if (twin.again < 2) different = (await differ(ctx, twin, real, taken)) || different;
    }
    if (thinking) await ctx.scheduler.runAfter(0, internal.think.work, args);
    if (different) return;

    const done = agents.filter(({ state, outcome }) => state === "done" && outcome);
    const inCopies = await Promise.all(
      done.map(({ world }) => ctx.runQuery(internal.crew.dayIn, { world, day: ask.day }) as Promise<Day>),
    );
    const keepsWord = new Map(
      done.map((agent, i) => [agent, promise(temperOf(agent).key, real, inCopies[i]!) === null]),
    );
    const left = ({ outcome }: Doc<"agents">) => outcome!.problems.length;
    const order = done.sort(
      (a, b) =>
        left(a) - left(b) ||
        +b.outcome!.measure.keptBig - +a.outcome!.measure.keptBig ||
        +keepsWord.get(b)! - +keepsWord.get(a)! ||
        worth(b) - worth(a) ||
        a.index - b.index,
    );
    for (const [place, { _id }] of order.entries()) await ctx.db.patch("agents", _id, { rank: place + 1 });
    await ctx.db.patch("asks", ask._id, { state: "ready", readyAt: Date.now() });
    await wake(ctx, ask.day, ask._id);
  },
});

/** How good a day is to whoever lives it, whatever the temper of the agent that made it. */
function worth({ outcome }: Doc<"agents">): number {
  const { kept, moved, dropped, later, asks, slack } = outcome!.measure;
  return 3 * kept - moved - 4 * dropped - 2 * later - 1.5 * asks.length + Math.min(slack, 30) / 15;
}

/**
 * Somebody has this very day already. When the rules know another one that suits this temper, it becomes that one. When
 * they don't, the two agree: a day with few ways out gets fewer than eight plans, and not one that is only different.
 */
async function differ(
  ctx: MutationCtx,
  twin: Doc<"agents">,
  real: Day,
  taken: Set<string>,
): Promise<boolean> {
  const { pulls, day } = plan(real, temperOf(twin).key);
  const shape = shapeOf(day);
  if (taken.has(shape) || !pulls.length) return false;
  taken.add(shape);
  const lease = await startOver(ctx, twin, { mode: "rules", todo: pulls as Pull[] });
  await ctx.scheduler.runAfter(0, internal.crew.step, { agent: twin._id, lease });
  return true;
}

/** A new copy and a new lease for an agent whose plan was no use. */
async function startOver(
  ctx: MutationCtx,
  agent: Doc<"agents">,
  how: Pick<Doc<"agents">, "mode" | "todo">,
): Promise<string> {
  await worlds.discard(ctx, agent.world);
  const lease = newToken();
  await ctx.db.patch("agents", agent._id, {
    ...how,
    lease,
    world: await openCopy(ctx, agent.day, agent.index),
    state: "working",
    again: agent.again + 1,
    outcome: null,
    fixedByRules: agent.fixedByRules || (agent.mode !== "rules" && how.mode === "rules"),
    doing: "Another plan is the same, so making a different one",
  });
  return lease;
}
