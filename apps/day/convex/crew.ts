// The eight at work. Each has a copy of the day and a lease on its job. This file is about the job. What a lever does to
// the copy is in `levers.ts`, and `ask.ts` is what a person sees of it all.
// elsewhere-ignore-file: this is about plans, so none of it is ever inside one
import type { Day, TemperKey } from "day-rules";
import { v } from "convex/values";
import type { Infer } from "convex/values";
import { newToken } from "./access";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, internalQuery as rawQuery } from "./_generated/server";
import { tellOthers, tellPulled } from "./brief";
import { bestFirst } from "./compare";
import type { Looked, Marked, ToCompare } from "./compare";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { agentsOf, contactsIn, isOpen, saidNoToday, temperOf, toPlan } from "./desk";
import { internalQuery, worlds } from "./elsewhere";
import { ASK_LIFE_MS, atMost, LEVERS_PER_STEP, limiter, RULES_MS, SPEND_PER_RUN, STEP_MS } from "./limits";
import { tellPhone } from "./phone/phones";
import { sendBack } from "./rank";
import { load } from "./rows";
import { looked, outcome, pulled } from "./schema";
import { toKeep } from "./talk/heard";

const lease = { agent: v.id("agents"), lease: v.string() };
type Lease = { agent: Id<"agents">; lease: string };
export type Pull = Infer<typeof pulled>;
/** How often the rules may start again when a plan of theirs is refused halfway. */
const PLANS = 3;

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

/** What not to hand to somebody. Null is everything. */
type No = { who: string; titles: string[] | null };
/** Who said no to what before, and who said no today. A model is not told, only that it has to ask somebody else. */
export async function noes(ctx: QueryCtx, id: Id<"days">): Promise<No[]> {
  const day = (await ctx.db.get("days", id))!;
  const [contacts, today] = await Promise.all([contactsIn(ctx, day), saidNoToday(ctx, day)]);
  return [
    ...contacts.map(({ key, contact }) => ({ who: key, titles: contact.saidNo })),
    ...[...today].map((who) => ({ who, titles: null })),
  ];
}

type Pulled = {
  told: { says: string; done: boolean }[];
  outcome: Doc<"agents">["outcome"];
  doing: string;
  now: Day;
};
/** Levers pulled by an agent in its own copy. The copy and the day come from its row, never from what it says. */
export async function pullFor(
  ctx: MutationCtx,
  agent: Doc<"agents">,
  pulls: Pull[],
  { strict = false, isAfresh = false, not = [] as No[] } = {},
): Promise<Pulled> {
  const { told, outcome, now }: Omit<Pulled, "doing"> = await ctx.runMutation(internal.levers.byCrew, {
    world: agent.world,
    day: agent.day,
    pulls,
    strict,
    isAfresh,
    not,
  });
  return {
    told,
    outcome: asHeard(outcome ?? agent.outcome, agent.heard),
    doing: told.findLast(({ done }) => done)?.says ?? agent.doing,
    now,
  };
}

/** The copy knows what they asked of the day, and not what they have said to this planner since. */
export const asHeard = <Of extends Doc<"agents">["outcome"]>(
  outcome: Of,
  heard: Doc<"agents">["heard"],
): Of =>
  outcome?.unkept && heard?.gone.length
    ? { ...outcome, unkept: outcome.unkept.filter(({ wish }) => !heard.gone.includes(wish)) }
    : outcome;

/** Follow the rules, a few levers at a time, so that the change can be followed on the screen. */
export const step = internalMutation({
  // `found`: what `mend.look` says to do. A step that has nothing to do yet asks it first.
  args: { ...lease, found: v.optional(v.array(pulled)), isAfresh: v.optional(v.boolean()) },
  handler: async (ctx, { found, isAfresh = false, ...args }) => {
    const agent = await atWork(ctx, args);
    if (!agent) return;
    let { todo, plans } = agent;
    // From a copy in which Dad has been asked already, there is no way to a day in which nobody asks Dad. And what a model
    // left behind may be beyond repair: when it is still broken after one plan, the next one is for the day as it broke.
    if (!todo && !found) {
      const isAfresh = missesAWish(agent) || (plans > 0 && isBroken(agent));
      return void (await ctx.scheduler.runAfter(0, internal.mend.look, { ...args, isAfresh }));
    }
    if (found) [todo, plans] = [found, plans + 1];
    todo ??= [];
    // Nothing they know helps here. What is still broken is worth telling all the same.
    if (!todo.length) {
      const now = { ...agent, ...(await pullFor(ctx, agent, [])) };
      if (plans !== 1 || !isBroken(now)) return void (await finishAgent(ctx, now));
      await ctx.db.patch("agents", agent._id, { outcome: now.outcome, plans });
      return void (await ctx.scheduler.runAfter(STEP_MS, internal.crew.step, args));
    }
    const { told, outcome, doing } = await pullFor(ctx, agent, todo.slice(0, LEVERS_PER_STEP), {
      strict: true,
      isAfresh,
    });
    const refused = told.some(({ done }) => !done);
    const rest = todo.slice(LEVERS_PER_STEP);
    const now = { ...agent, outcome, doing };
    // What a model did before may not fit any more. Then the rules go on from here, as they do for a live one.
    if (agent.mode === "replay" && (refused || (!rest.length && outcome?.problems.length)))
      return void (await handToRules(ctx, now));
    const again = refused || (!rest.length && (missesAWish(now) || (plans === 1 && isBroken(now))));
    if (again ? plans >= PLANS : !rest.length) return void (await finishAgent(ctx, now));
    // After a refusal the day has moved on under the plan. Look again and make a new one from here.
    await ctx.db.patch("agents", agent._id, { outcome, doing, plans, todo: again ? null : rest });
    await ctx.scheduler.runAfter(STEP_MS, internal.crew.step, args);
  },
});

/** The day that the rules have to find a way for, and the same one as they should see it: who said no is not asked again. */
export const toMend = rawQuery({
  args: { ...lease, isAfresh: v.boolean() },
  handler: async (ctx, { isAfresh, ...args }): Promise<{ day: Day; seen: Day; temper: TemperKey } | null> => {
    const agent = await atWork(ctx, args);
    if (!agent) return null;
    const row = (await ctx.db.get("days", agent.day))!;
    const day: Day = isAfresh
      ? await load(ctx, row)
      : await ctx.runQuery(internal.crew.dayIn, { world: agent.world, day: agent.day });
    const asked = toKeep(day, agent.heard, isAfresh);
    return { day: asked, seen: await toPlan(ctx, row, asked), temper: temperOf(agent).key };
  },
});

/** What every agent of an ask has to know to start thinking. */
export const briefs = rawQuery({
  args: { ask: v.id("asks") },
  handler: async (ctx, { ask }) => {
    const all = await agentsOf(ctx, ask);
    const agents = all.filter(({ state, mode }) => state === "working" && mode === "ai");
    const row = agents[0] && (await ctx.db.get("days", agents[0].day));
    if (!row) return null;
    const day = await load(ctx, row);
    const done = all.filter(({ state }) => state === "done");
    const others = done.map(({ outcome }) => outcome!.changes.map(({ says }) => says));
    const jobs = agents.map((agent) => ({
      agent: agent._id,
      lease: agent.lease,
      temper: temperOf(agent).key,
      others: agent.again ? tellOthers(others, agent.todo as Parameters<typeof tellOthers>[1]) : null,
    }));
    // What a planner on its second go made has to stay different from these, also when it is tidied up.
    const takenIn = agents.some((agent) => agent.again)
      ? done.map(({ world }) => ({ world, day: row._id }))
      : [];
    const { startedAt } = (await ctx.db.get("asks", ask))!;
    return { day, jobs, takenIn, isSample: !!row.sample, startedAt };
  },
});

/** What came of it, and the day in the copy now. No day: nobody waits any more. */
type Tries = { says: string[]; works: boolean; day: Day | null };
/** A model wants to pull levers. It only says which and how. Where that happens is on the agent's row. */
export const tryLevers = internalMutation({
  args: { ...lease, pulls: v.array(pulled), isAfresh: v.optional(v.boolean()) },
  handler: async (ctx, { pulls, isAfresh, ...given }): Promise<Tries> => {
    const agent = await atWork(ctx, given);
    if (!agent)
      return {
        says: pulls.map(() => "Nobody is waiting for this plan any more. Stop."),
        works: true,
        day: null,
      };
    const { told, outcome, doing, now } = await pullFor(ctx, agent, pulls, {
      not: await noes(ctx, agent.day),
      isAfresh,
    });
    await ctx.db.patch("agents", agent._id, { outcome, doing });
    const left = outcome && outcome.problems;
    const works = left?.length === 0;
    const says = told.map(({ says }) => says);
    return {
      // On a retry, the planner still has to check for a missing hand-back before it can say the day works.
      says: agent.again && works ? says : tellPulled(says, left),
      works,
      day: now,
    };
  },
});

/** The model has said what it had to say. If the day does not work yet, the rules finish it in the same copy. */
export const thought = internalMutation({
  args: { ...lease, spent: v.number(), by: v.optional(v.string()), asIs: v.optional(v.boolean()) },
  handler: async (ctx, { spent, by, asIs, ...given }) => {
    // Scheduled, so that it is tried again when all eight do this at the same moment.
    await ctx.scheduler.runAfter(0, internal.purse.giveBack, {
      purse: "modelSpend",
      unused: SPEND_PER_RUN - spent,
    });
    const agent = await atWork(ctx, given);
    if (!agent) return;
    if (by) await ctx.db.patch("agents", agent._id, { by });
    // A friend has said what they leave open, and no rule knows better.
    if (agent.outcome && (asIs || (!agent.outcome.problems.length && !missesAWish(agent))))
      await finishAgent(ctx, agent);
    else await handToRules(ctx, agent);
  },
});

const isBroken = ({ outcome }: Pick<Doc<"agents">, "outcome">) => !!outcome?.problems.length;
/** Something they asked of every plan that this one could do, and does not. */
const missesAWish = ({ outcome }: Pick<Doc<"agents">, "outcome">) =>
  outcome?.unkept?.some(({ never }) => !never) ?? false;

/** Hedra is paid out of a purse nobody fills up by itself: so many runs a day for everybody, and then the other model does it all. */
export const mayUseHedra = internalMutation({
  args: { runs: v.number() },
  handler: async (ctx, { runs }) => (await limiter.limit(ctx, "hedraPerDay", { count: runs })).ok,
});

/** What a lever you pulled yourself in a copy came to. Part of the same transaction, so the desk always tells what is in the copy. */
export const noted = internalMutation({
  args: { world: v.string(), doing: v.string(), outcome },
  handler: async (ctx, { world, doing, outcome }) => {
    const agent = await agentIn(ctx, world);
    if (agent)
      await ctx.db.patch("agents", agent._id, {
        ...{ doing, outcome: asHeard(outcome, agent.heard), was: undefined },
      });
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
  ctx.db
    .query("agents")
    .withIndex("by_world", (q) => q.eq("world", world))
    .unique();

/**
 * Your own levers have a limit too, for real and in a plan. A copy cannot count, so it asks here, and names itself to be let
 * out. The limit is on the day, whichever copy of it you change.
 */
export const slowDown = internalMutation({
  args: { day: v.id("days"), world: v.optional(v.string()) },
  handler: (ctx, { day }) => atMost(ctx, "changePerDay", day, "That is a lot of changes at once."),
});

export async function finishAgent(ctx: MutationCtx, { _id, ask, outcome, doing }: Doc<"agents">) {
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
    was: undefined,
    begun: agent.begun || (agent.mode !== "rules" && !!agent.outcome?.changes.length),
    state: "working",
    todo: null,
  });
  await ctx.scheduler.runAfter(0, internal.crew.step, taken);
}

/** The real day has moved on, because somebody answered or you changed it. Bring one plan up to date, and mend what broke. */
export const catchUp = internalMutation({
  args: { agent: v.id("agents") },
  handler: async (ctx, args) => {
    const agent = await ctx.db.get("agents", args.agent);
    const ask = agent && (await ctx.db.get("asks", agent.ask));
    if (!agent || !ask || !isOpen(ask)) return;
    await worlds.refresh(ctx, agent.world);
    // Still at it: a plan the rules made for the day before is no good any more, and a model hears it from the next lever.
    if (agent.state === "working") return void (await ctx.db.patch("agents", agent._id, { todo: null }));
    const { outcome } = await pullFor(ctx, agent, []);
    if (!outcome?.problems.length)
      return void (await ctx.db.patch("agents", agent._id, { outcome, was: undefined }));
    await handToRules(ctx, {
      ...agent,
      outcome,
      plans: 0,
      doing: "The day has changed, so changing this plan",
    });
    if (ask.state === "working") return;
    await ctx.db.patch("asks", ask._id, { state: "working" });
    await ctx.scheduler.runAfter(RULES_MS, internal.ask.hurry, {
      ask: ask._id,
      since: ask.readyAt,
      last: true,
    });
  },
});

/**
 * Is nobody at work any more? A step of its own, because it reads all eight agents: inside `finishAgent` every lever of
 * a neighbour would make it start again. The last few often finish at the same moment, so whoever sees it first says so,
 * and the eight are compared once.
 */
export const ready = internalMutation({
  args: { ask: v.id("asks") },
  handler: async (ctx, { ask: id }) => {
    const ask = await ctx.db.get("asks", id);
    if (!ask || ask.watched || !(await mayCompare(ctx, ask))) return;
    await ctx.scheduler.runAfter(0, internal.compare.plans, { ask: id });
  },
});
/** The same, for the action that has been there all along: true when it is to compare them now, and null when nobody waits. */
export const claim = internalMutation({
  args: { ask: v.id("asks") },
  handler: async (ctx, { ask: id }): Promise<boolean | null> => {
    const ask = await ctx.db.get("asks", id);
    return ask?.state === "working" && ask.watched ? await mayCompare(ctx, ask) : null;
  },
});
/** The action that thinks is about to end. Whoever is still at work gets compared the other way. */
export const letGo = internalMutation({
  args: { ask: v.id("asks") },
  handler: async (ctx, { ask: id }) => {
    const ask = await ctx.db.get("asks", id);
    if (!ask?.watched) return;
    await ctx.db.patch("asks", id, { watched: undefined, comparing: undefined });
    if (ask.state === "working") await ctx.scheduler.runAfter(0, internal.crew.ready, { ask: id });
  },
});
async function mayCompare(ctx: MutationCtx, { _id, state, comparing }: Doc<"asks">): Promise<boolean> {
  if (state !== "working" || comparing || (await agentsOf(ctx, _id)).some(isWorking)) return false;
  await ctx.db.patch("asks", _id, { comparing: true });
  return true;
}
const isWorking = ({ state }: Doc<"agents">) => state === "working";

/** Says whether a plan is still the one that was looked at. */
const markOf = ({ lease, outcome, opened }: Doc<"agents">) =>
  `${lease} ${outcome?.shape}${opened ? " opened" : ""}`;
type Done = Doc<"agents"> & { outcome: NonNullable<Doc<"agents">["outcome"]> };
const isDone = (agent: Doc<"agents">): agent is Done => agent.state === "done" && agent.outcome !== null;
/** Nobody goes back to work this often. */
const ENOUGH = 99;
const toRank = (agent: Done): Marked => ({
  agent: agent._id,
  key: temperOf(agent).key,
  again: agent.opened ? ENOUGH : agent.again,
  problems: agent.outcome.problems.length,
  unkept: agent.outcome.unkept?.length ?? 0,
  measure: agent.outcome.measure,
  shape: agent.outcome.shape,
});

/**
 * The day as it is, and where to find what the eight made of it. Null while somebody is at work, and when nobody waits. Eight
 * copies are a lot for one query, so whoever asks reads them next to each other, and a copy that is as it was costs nothing.
 */
export const toCompare = rawQuery({
  args: { ask: v.id("asks") },
  handler: async (ctx, { ask: id }): Promise<ToCompare> => {
    const ask = await ctx.db.get("asks", id),
      agents = await agentsOf(ctx, id);
    if (ask?.state !== "working" || agents.some(isWorking)) return null;
    const row = (await ctx.db.get("days", ask.day))!;
    const real = await toPlan(ctx, row, await load(ctx, row));
    const made = agents.filter(isDone).map((agent) => ({
      ...toRank(agent),
      mark: markOf(agent),
      at: { world: agent.world, day: agent.day },
    }));
    return { real, made, first: ask.first ?? null, isSample: !!row.sample, startedAt: ask.startedAt };
  },
});

/** The eight have been compared. If one of them has changed since, they have to be compared again. */
export const compared = internalMutation({
  args: {
    ask: v.id("asks"),
    marks: v.array(v.string()),
    ways: v.array(
      v.object({ agent: v.id("agents"), pulls: v.array(pulled), doing: v.string(), byRules: v.boolean() }),
    ),
    best: v.array(v.object({ agent: v.id("agents"), ...looked.fields })),
  },
  handler: async (ctx, { ask: id, marks, ways, best }): Promise<void> => {
    const ask = await ctx.db.get("asks", id);
    if (ask?.state !== "working") return;
    const agents = await agentsOf(ctx, id);
    const isSame = !agents.some(isWorking) && agents.filter(isDone).map(markOf).join() === marks.join();
    if (isSame && !ways.length) return void (await rank(ctx, ask, best));
    await ctx.db.patch("asks", id, { comparing: undefined });
    if (isSame) {
      const first =
        ask.first ?? best.find(({ agent }) => isGood(agents.find(({ _id }) => _id === agent)!))?.agent;
      await ctx.db.patch("asks", id, { first });
      await sendBack(ctx, ask, agents, ways);
    } else await ctx.scheduler.runAfter(0, internal.crew.ready, { ask: id });
  },
});

/** Comparing them went wrong, or took too long. Then the best comes first as far as the numbers know. */
export const rankPlainly = internalMutation({
  args: { ask: v.id("asks") },
  handler: async (ctx, { ask: id }) => {
    const ask = await ctx.db.get("asks", id),
      agents = await agentsOf(ctx, id);
    if (ask?.state !== "working") return;
    if (agents.some(isWorking)) return void (await ctx.db.patch("asks", id, { comparing: undefined }));
    await rank(
      ctx,
      ask,
      bestFirst(agents.filter(isDone).map(toRank), () => false).map((agent) => ({ agent })),
    );
  },
});

const isGood = (agent: Doc<"agents">) => isDone(agent) && !isBroken(agent) && !missesAWish(agent);

type Placed = Looked | Pick<Looked, "agent">;
async function rank(ctx: MutationCtx, { _id, day, first }: Doc<"asks">, places: Placed[]) {
  // Somebody may be looking at our pick by now, so it stays that.
  const best = places.toSorted((a, b) => +(b.agent === first) - +(a.agent === first));
  for (const [place, { agent, ...looked }] of best.entries())
    await ctx.db.patch("agents", agent, { rank: place + 1, looked: "shape" in looked ? looked : undefined });
  await ctx.db.patch("asks", _id, {
    ...{ state: "ready", readyAt: Date.now(), comparing: undefined, first: undefined },
  });
  await tellPhone(ctx, day, _id);
}
