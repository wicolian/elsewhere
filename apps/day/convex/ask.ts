// "Give me eight days that still work." An ask opens a copy of the day for each agent and merges the one you keep.
// elsewhere-ignore-file: this is about plans, so none of it is ever inside one
import {
  applyShock,
  choiceIn,
  ideasOf,
  needsPlan,
  plan,
  problems,
  SAMPLES,
  TEMPERS,
  toTell,
} from "day-rules";
import type { Day } from "day-rules";
import { v } from "convex/values";
import { enter, key, newToken, refuse } from "./access";
import type { Who } from "./access";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { env, internalMutation, mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { clashesOf, closeAsk, keepCopy, openCopy, stopAsk } from "./agents/copies";
import type { Pull } from "./crew";
import { agentIn, finishAgent, handToRules } from "./crew";
import { agentsOf, isOpen, openAsk, readingOf, temperOf, toPlan } from "./desk";
import { AGENTS, ASK_LIFE_MS, atMostForAll, limiter, RULES_MS, SPEND_PER_RUN, THINK_MS } from "./limits";
import { tellClash } from "./clashes";
import { RECORDINGS } from "./recordings";
import { load, save } from "./rows";
import { lookOf, shapeOf } from "./same";
import { forTheDay } from "./talk/heard";

const OVER = "These plans are no longer open. Ask for eight new ones.";

export const start = mutation({
  args: { day: v.id("days"), ...key },
  returns: v.id("asks"),
  handler: (ctx, { day, ...who }) => startAsk(ctx, day, who),
});

/** `life`: how long they are of use, when that is not the usual. `byRules`: nobody pressed a button, so no money is spent. */
type Asking = { life?: number; byRules?: boolean };
export async function startAsk(
  ctx: MutationCtx,
  id: Id<"days">,
  who: Who,
  { life = ASK_LIFE_MS, byRules = false }: Asking = {},
): Promise<Id<"asks">> {
  const { day } = await enter(ctx, id, who, "change");
  // The day is about to change. Plans for the day before that are of no use to anybody.
  if ((await readingOf(ctx, day._id))?.text != null)
    refuse("Your words are still being read. Ask again in a moment.");
  const now = await load(ctx, day);
  if (!needsPlan(now)) refuse("Nothing is wrong with this day. Say what happened first.");
  // Nobody can plan you into two places at once. First you choose, and then the rest can be planned.
  const choice = now.friend ? null : choiceIn(now);
  if (choice && choice.things.length > 1) refuse(choice.says);
  await atMostForAll(ctx, "ask", day.account ?? day.visitor ?? day._id, {
    visitor: "That is all the plans for this hour.",
    all: "That is all the plans we can make today.",
  });
  const before = await openAsk(ctx, day._id);
  if (before) await stopAsk(ctx, before);

  const seen = await toPlan(ctx, day, now);
  const model =
    !byRules &&
    !!env.AGENT_MODEL &&
    (await limiter.limit(ctx, "modelSpend", { count: AGENTS * SPEND_PER_RUN })).ok;
  const ask = await ctx.db.insert("asks", {
    day: day._id,
    state: "working",
    kept: null,
    startedAt: Date.now(),
    readyAt: null,
    ...(model ? { watched: true } : {}),
    ...(life === ASK_LIFE_MS ? {} : { life }),
  });
  const recorded = model ? undefined : recordingOf(day, now),
    ideas = model ? [] : ideasOf(now);
  for (const [index, temper] of TEMPERS.slice(0, AGENTS).entries()) {
    const lease = newToken(),
      run = recorded?.[temper.key],
      // No money for the eight: then they take turns with what whoever read the day thought of at once.
      idea = ideas.length
        ? ideas[index % ideas.length]!.map((args): Pull => ({ name: "change", args }))
        : undefined;
    const agent = await ctx.db.insert("agents", {
      day: day._id,
      ask,
      index,
      world: await openCopy(ctx, day._id, index, life),
      lease,
      mode: model ? "ai" : run ? "replay" : "rules",
      state: "working",
      fixedByRules: false,
      doing: "Reading your day",
      // The rules make all eight in one go, so it is done here once and not by every agent. With wishes to keep that can
      // take too long for a mutation, and then each of them looks for itself.
      todo: idea ?? (model || now.wishes ? null : (run ?? (plan(seen, temper.key).pulls as Pull[]))),
      plans: 0,
      again: 0,
      outcome: null,
      rank: null,
    });
    // Not all in the same instant: it is easier to follow, and they do not stand in each other's way.
    if (!model) await ctx.scheduler.runAfter(index * 40, internal.crew.step, { agent, lease });
  }
  if (model) await ctx.scheduler.runAfter(0, internal.think.work, { ask });
  await ctx.scheduler.runAfter((model ? THINK_MS : 0) + RULES_MS, internal.ask.hurry, {
    ask,
    since: null,
    last: !model,
  });
  await ctx.scheduler.runAfter(0, internal.sweep.oldAsks, { day: day._id });
  await ctx.scheduler.runAfter(life, internal.ask.expire, { ask });
  return ask;
}

/** Whether a model is switched on here, and which one did the sample days earlier. */
export const planners = query({
  args: {},
  returns: v.object({ live: v.boolean(), earlier: v.union(v.string(), v.null()) }),
  handler: async () => ({ live: !!env.AGENT_MODEL, earlier: RECORDINGS[0]?.model ?? null }),
});

/** What a model did with this very day before: a sample with one thing gone wrong, and nothing touched since. */
function recordingOf(row: Doc<"days">, now: Day) {
  const [shock, ...more] = row.shocks;
  const sample = SAMPLES.find(({ key }) => key === row.sample),
    trouble = sample?.shocks.find(({ key }) => key === shock);
  // A run from before they asked for anything knows nothing of it.
  if (!sample || !trouble || more.length || now.wishes) return undefined;
  const fresh = applyShock(sample.day, trouble);
  const isFresh =
    shapeOf(now) === shapeOf(fresh) &&
    now.travel === fresh.travel &&
    now.blocks.length === fresh.blocks.length;
  return isFresh ? recordedFor(row)?.pulls : undefined;
}
const recordedFor = ({ sample, shocks }: Doc<"days">) =>
  RECORDINGS.find((one) => one.sample === sample && one.shock === shocks[0]);

/** The plans of a day that are open right now, for a screen that has just been opened. */
export const current = query({
  args: { day: v.string(), ...key },
  returns: v.union(v.id("asks"), v.null()),
  handler: async (ctx, { day: id, ...who }) =>
    (await openAsk(ctx, (await enter(ctx, id, who, "see")).day._id))?._id ?? null,
});

const NOTHING_YET = {
  shape: null,
  problems: [],
  changes: [],
  letters: [],
  measure: null,
  unkept: [],
  unsolved: [],
};
export const view = query({
  args: { ask: v.id("asks"), ...key },
  handler: async (ctx, { ask: id, ...who }) => {
    const ask = (await ctx.db.get("asks", id)) ?? refuse(OVER);
    const { day, owner } = await enter(ctx, ask.day, who, "see");
    const agents = isOpen(ask) || ask.kept ? await agentsOf(ctx, ask._id) : [];
    const isPlayed = agents.some(({ mode }) => mode === "replay");
    const { model, on } = (isPlayed && recordedFor(day)) || { model: null, on: null };
    return {
      day: ask.day,
      /** The model whose earlier run is played here, and when that was. */
      earlier: model && on ? { model, on } : null,
      state: ask.state,
      kept: ask.kept,
      startedAt: ask.startedAt,
      readyAt: ask.readyAt,
      agents: agents.map((agent) => {
        const { index, world, state, mode, fixedByRules, by, doing, outcome, rank } = agent;
        const { key, name, says } = TEMPERS[index]!;
        const { unkept = [], unsolved = [], ...result } = outcome ?? { ...NOTHING_YET };
        return {
          ...{ key, name, says, world, state, mode, fixedByRules, doing, rank, ...result },
          isFirst: ask.first === agent._id,
          begun: !!agent.begun,
          /** The model that thought for it, when it has a name of its own. */
          mind: by ?? null,
          /** Plans with one shape are shown as one. */
          shape: lookOf(agent).like,
          /** Why it is not what its name says, when no plan can be that today. */
          untrue: lookOf(agent).untrue,
          /** What they asked of every plan and this one does not do. Not for guests: it may be about them. */
          unkept: owner ? unkept : [],
          /** What went wrong and this plan does nothing about. Not for guests: these are your own words. */
          unsolved: owner ? unsolved : [],
        };
      }),
    };
  },
});

/** The plan, its ask and its day, for somebody who may see it. Every plan of an ask that is over is gone. */
async function planOf(ctx: QueryCtx, world: string, who: Who, to: "see" | "change") {
  const agent = (await agentIn(ctx, world)) ?? refuse(OVER);
  const { day, owner } = await enter(ctx, agent.day, who, to);
  const ask = await ctx.db.get("asks", agent.ask);
  if (!ask || !isOpen(ask)) refuse(OVER);
  return { agent, ask, day, owner };
}

/** They have opened a plan. It stays as it is while the others go on. False when its planner has just begun another one. */
export const open = mutation({
  args: { world: v.string(), ...key },
  returns: v.boolean(),
  handler: async (ctx, { world, ...who }) => {
    const { agent } = await planOf(ctx, world, who, "change");
    if (agent.state !== "done") return false;
    if (!agent.opened) await ctx.db.patch("agents", agent._id, { opened: true });
    return true;
  },
});

/** What keeping this plan would do, and what stands in the way right now. */
export const review = query({
  args: { world: v.string(), ...key },
  handler: async (ctx, { world, ...who }) => {
    const { agent, day, owner } = await planOf(ctx, world, who, "see");
    const people = new Map((await load(ctx, day)).people.map((person) => [person.key, person.name]));
    return {
      name: temperOf(agent).name,
      changes: agent.outcome?.changes ?? [],
      problems: agent.outcome?.problems ?? [],
      unkept: owner ? (agent.outcome?.unkept ?? []) : [],
      letters: (agent.outcome?.letters ?? []).map((letter) => ({
        ...letter,
        name: people.get(letter.to) ?? letter.to,
      })),
      clashes: await tell(ctx, await clashesOf(ctx, world)),
    };
  },
});

const tell = (ctx: QueryCtx, clashes: Parameters<typeof tellClash>[0][]) =>
  Promise.all(clashes.map(async (clash) => tellClash(clash, await ctx.db.get(clash.id as Id<"things">))));

export const keep = mutation({
  args: {
    world: v.string(),
    ...key,
    settle: v.optional(v.record(v.string(), v.union(v.literal("reality"), v.literal("world")))),
  },
  handler: (ctx, { world, settle = {}, ...who }) => keepPlan(ctx, world, who, settle),
});

export async function keepPlan(
  ctx: MutationCtx,
  world: string,
  who: Who,
  settle: Record<string, "reality" | "world">,
) {
  const { agent, ask, day } = await planOf(ctx, world, who, "change");
  if (agent.state !== "done") refuse("This plan is not finished yet.");
  const before = await load(ctx, day);
  const merged = await keepCopy(ctx, world, settle);
  if (!merged.ok) return { ok: false as const, clashes: await tell(ctx, merged.clashes) };
  // The day may have moved on since the copy was made. Refusing here undoes the merge, letters and all.
  const after = await load(ctx, day);
  await save(ctx, day, after, settled(forTheDay(before, after, agent.heard)));
  const wrong = problems(after)
    .map(({ says }) => says)
    .filter((says) => !agent.outcome!.problems.includes(says));
  if (wrong.length) refuse(`This plan does not work any more. ${wrong[0]}`);
  await closeAsk(ctx, ask, world);
  const yours = toTell(before, after);
  // What they have not heard yet from an earlier plan still counts, unless this one changed the same thing again.
  const older = (day.yours ?? []).filter(
    (one) => !one.done && !yours.some(({ who, thing }) => who === one.who && thing === one.thing),
  );
  await ctx.db.patch("days", day._id, {
    yours: [...older, ...yours.map((one) => ({ ...one, done: false }))],
  });
  return {
    ok: true as const,
    changed: merged.added + merged.changed + merged.removed,
    sent: agent.outcome!.letters.length,
    yours: yours.map(({ says }) => says),
  };
}

/** What a friend thought of before is done or no longer wanted. What they know about the day still counts. */
const settled = (day: Day): Day =>
  day.friend ? { ...day, friend: { ...day.friend, problem: "", plans: [] } } : day;

/**
 * Whoever is still thinking has had its time. The rules finish the job. Looks again until the ask is ready, so a step that
 * was lost on the way never leaves somebody waiting. `since` is when this ask was ready before, if it was: a timer from
 * before the day changed must not cut off the work that came after.
 */
export const hurry = internalMutation({
  args: { ask: v.id("asks"), since: v.union(v.number(), v.null()), last: v.boolean() },
  handler: async (ctx, { ask: id, since, last }) => {
    const ask = await ctx.db.get("asks", id);
    if (ask?.state !== "working" || ask.readyAt !== since) return;
    // Whoever was to compare them may be gone with their server. From here on they are compared the other way.
    if (ask.watched) await ctx.db.patch("asks", id, { watched: undefined });
    const slow: Doc<"agents">[] = (await agentsOf(ctx, id)).filter(({ state }) => state === "working");
    for (const agent of slow) await (last ? finishAgent : handToRules)(ctx, agent);
    // They are all done, and comparing them went wrong.
    if (!slow.length) await ctx.scheduler.runAfter(0, internal.crew.rankPlainly, { ask: id });
    await ctx.scheduler.runAfter(RULES_MS, internal.ask.hurry, { ask: id, since, last: true });
  },
});

export const expire = internalMutation({
  args: { ask: v.id("asks") },
  handler: async (ctx, args) => {
    const ask = await ctx.db.get("asks", args.ask);
    if (ask && isOpen(ask)) await stopAsk(ctx, ask);
  },
});
