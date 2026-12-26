// Talking to one of the eight about its plan: "Can the dentist be at three?" It changes its own copy, as you could by hand, and
// says what came of it. All at once or not at all, so a plan never breaks because somebody talked to it.
// elsewhere-ignore-file: this is about plans, so none of it is ever inside one
import { changes } from "day-rules";
import type { Day, TemperKey } from "day-rules";
import { v } from "convex/values";
import { enter, key, refuse } from "../access";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { env, internalMutation, mutation, query } from "../_generated/server";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Who } from "../access";
import { agentIn, noes, pullFor } from "../crew";
import type { Pull } from "../crew";
import { isOpen, temperOf } from "../desk";
import { atMost, atMostForAll, limiter, SPEND_PER_TALK } from "../limits";
import { load } from "../rows";
import { pulled } from "../schema";
import { TALK_CHARS } from "../sizes";
import { doneAloud, planAloud } from "./aloud";
import { inOneBreath } from "../../src/pages/day/captions";
import { after, followsFrom, missing } from "./rules";

const OVER = "This plan is no longer open.";
const mine = { world: v.string(), ...key };

/** What there is here: somebody who thinks, and somebody who speaks. */
export const on = query({
  args: {},
  returns: v.object({ answers: v.boolean(), speaks: v.boolean() }),
  handler: async () => ({ answers: !!env.AGENT_MODEL, speaks: !!env.ELEVENLABS_API_KEY }),
});

/** The plan this is about, when it is ready and somebody may do this with it. */
async function plan(ctx: QueryCtx, world: string, who: Who, to: "see" | "change") {
  const agent = (await agentIn(ctx, world)) ?? refuse(OVER);
  const { day } = await enter(ctx, agent.day, who, to);
  if (!isOpen(await ctx.db.get("asks", agent.ask))) refuse(OVER);
  if (agent.state !== "done" || !agent.outcome) refuse("This plan is not finished yet.");
  return { agent, day, outcome: agent.outcome };
}

/** Somebody said something to a planner. What it has to know to answer. */
export const begin = internalMutation({
  args: { ...mine, text: v.string() },
  handler: async (ctx, { world, text: given, ...who }) => {
    const { agent, day } = await plan(ctx, world, who, "change");
    const text = given.trim();
    if (!text) refuse("Say something first.");
    if (text.length > TALK_CHARS) refuse(`Keep it under ${TALK_CHARS} letters.`);
    const instead = "Tap a building to change it yourself.";
    await atMost(ctx, "changePerDay", day._id, "That is a lot of changes at once.");
    await atMostForAll(ctx, "talk", day.account ?? day.visitor ?? day._id, {
      visitor: "That is a lot of talking for one hour.",
      all: "The planners have talked enough for today.",
      instead,
    });
    const { ok } = await limiter.limit(ctx, "modelSpend", { count: SPEND_PER_TALK });
    if (!ok) refuse(`The planners have thought enough for today. ${instead}`);
    const now: Day = await ctx.runQuery(internal.crew.dayIn, { world, day: day._id });
    return {
      ...{ agent: agent._id, temper: temperOf(agent).key, text, now },
      real: await load(ctx, day),
      not: await noes(ctx, day._id),
    };
  },
});

/** Do it in the copy. The rules have seen it work already, so when something is refused now, the day has just changed. */
async function put(ctx: MutationCtx, agent: Doc<"agents">, pulls: Pull[], isAfresh: boolean, more: Said) {
  const { told, outcome, doing } = await pullFor(ctx, agent, pulls, {
    strict: true,
    isAfresh,
    not: await noes(ctx, agent.day),
  });
  if (agent.state !== "done" || told.some(({ done }) => !done))
    refuse("Your day changed just now. Say that again.");
  await ctx.db.patch("agents", agent._id, { outcome, doing, ...more });
}
type Said = Pick<Doc<"agents">, "was" | "said">;

export const change = internalMutation({
  args: { agent: v.id("agents"), pulls: v.array(pulled), isAfresh: v.boolean(), was: v.string() },
  returns: v.null(),
  handler: async (ctx, { agent: id, pulls, isAfresh, was }) => {
    const agent = await ctx.db.get("agents", id);
    if (!agent || !isOpen(await ctx.db.get("asks", agent.ask))) refuse(OVER);
    await put(ctx, agent, pulls, isAfresh, { was });
    return null;
  },
});

/** What a planner answers. */
export const answer = v.object({
  says: v.string(),
  /** The plan is different now, and that can be taken back. */
  changed: v.boolean(),
  /** What comes of that when they keep it, such as who has to say yes. */
  follows: v.string(),
  /** What does work, when what they asked for does not. The rules have tried each of them. */
  offers: v.array(v.object({ says: v.string(), pulls: v.array(pulled) })),
});

/** No offer takes more levers than this. */
const LEVERS_PER_OFFER = 6;
/** They tapped one of the offers. Whatever a browser sends here, the plan works after it as well as it did before, or it stays. */
export const take = mutation({
  args: { ...mine, pulls: v.array(pulled) },
  returns: answer,
  handler: async (ctx, { world, pulls, ...who }) => {
    const { agent, day } = await plan(ctx, world, who, "change");
    await atMost(ctx, "changePerDay", day._id, "That is a lot of changes at once.");
    const now: Day = await ctx.runQuery(internal.crew.dayIn, { world, day: day._id });
    const real = await load(ctx, day);
    const then = pulls.length > LEVERS_PER_OFFER ? "" : after(now, pulls);
    if (typeof then === "string" || missing({ real, asked: real, now }, then).length)
      refuse("That does not work any more. Ask me again.");
    const did = changes(now, then);
    if (!did.length) refuse("This plan does that already.");
    const says = doneAloud(did);
    await put(ctx, agent, pulls, false, { was: JSON.stringify(now), said: says });
    return { says, changed: true, follows: followsFrom({ real, asked: real, now }, then), offers: [] };
  },
});

/** What it said last, for whoever wants to hear it. Nobody can make it say anything else. */
export const answered = internalMutation({
  args: { agent: v.id("agents"), said: v.string() },
  returns: v.null(),
  handler: async (ctx, { agent, said }) => {
    if (await ctx.db.get("agents", agent)) await ctx.db.patch("agents", agent, { said });
    return null;
  },
});

/** Take back what it did last because you said so. Whatever you did by hand after that would go with it, so then it is too late. */
export const undo = mutation({
  args: mine,
  returns: v.null(),
  handler: async (ctx, { world, ...who }) => {
    const { agent, day } = await plan(ctx, world, who, "change");
    if (!agent.was) refuse("The plan has changed since then. Tap a building to change it back.");
    const outcome: Doc<"agents">["outcome"] = await ctx.runMutation(internal.levers.backTo, {
      ...{ world, day: day._id, was: agent.was },
    });
    await ctx.db.patch("agents", agent._id, { outcome, doing: "Put it back", was: undefined });
    return null;
  },
});

export const what = v.union(v.literal("plan"), v.literal("pitch"), v.literal("answer"));
/** The words to say out loud, and who says them. */
export const lines = internalMutation({
  args: { ...mine, what },
  handler: async (ctx, { world, what, ...who }): Promise<{ text: string; temper: TemperKey }> => {
    const { agent, day, outcome } = await plan(ctx, world, who, "see");
    const pitch = async (): Promise<string> =>
      inOneBreath(
        temperOf(agent).key,
        await load(ctx, day),
        await ctx.runQuery(internal.crew.dayIn, { world, day: day._id }),
        outcome,
      );
    const text =
      what === "answer"
        ? agent.said
        : what === "pitch"
          ? await pitch()
          : planAloud(temperOf(agent).name, outcome.changes);
    if (!text) return refuse("There is nothing to say yet.");
    await atMostForAll(ctx, "speak", who.visitor ?? day._id, {
      visitor: "That is a lot of listening for one hour.",
      all: "The planners have lost their voice for today.",
      instead: "The words are on the screen.",
    });
    return { text, temper: temperOf(agent).key };
  },
});
