// Talking to one of the eight about its plan: "Can the dentist be at three?" It changes its own copy, as you could by hand, and
// says what came of it. All at once or not at all, so a plan never breaks because somebody talked to it.
// elsewhere-ignore-file: this is about plans, so none of it is ever inside one
import { changes, openingOf, unkept, withWishes } from "day-rules";
import type { Day, TemperKey } from "day-rules";
import { v } from "convex/values";
import { enter, key, refuse } from "../access";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { env, internalMutation, mutation, query } from "../_generated/server";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Who } from "../access";
import { agentIn, asHeard, noes, pullFor } from "../crew";
import type { Pull } from "../crew";
import { isOpen, temperOf } from "../desk";
import { lookOf } from "../same";
import { atMost, atMostForAll, limiter, SPEND_PER_TALK } from "../limits";
import { load } from "../rows";
import { pulled, wanted } from "../schema";
import { TALK_CHARS } from "../sizes";
import { doneAloud, planAloud } from "./aloud";
import { lineTo } from "./cast";
import { add, asAsked, asHeld, less, overruledBy, stays } from "./heard";
import type { Fresh } from "./heard";
import { inOwnWords } from "./own";
import { pitch } from "./pitch";
import { after, followsFrom, missing } from "./rules";
import { stuckAloud } from "./stuck";

const OVER = "This plan is no longer open.";
const mine = { world: v.string(), ...key };
const fresh = v.object({ wishes: v.array(wanted), gone: v.array(v.string()) });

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
      heard: agent.heard,
    };
  },
});

/** Do it in the copy. The rules have seen it work already, so when something is refused now, the day has just changed. */
async function put(ctx: MutationCtx, agent: Doc<"agents">, change: Change, more: Said) {
  const { pulls, isAfresh, heard } = change;
  const now = { ...agent, heard: less(agent.heard, heard.gone) };
  const { told, outcome, doing } = await pullFor(ctx, now, pulls, {
    strict: true,
    isAfresh,
    not: await noes(ctx, agent.day),
  });
  if (agent.state !== "done" || told.some(({ done }) => !done))
    refuse("Your day changed just now. Say that again.");
  await ctx.db.patch("agents", agent._id, {
    ...{ outcome, doing, offered: undefined, heardWas: agent.heard },
    heard: await withThis(ctx, agent, heard),
    ...more,
  });
}
type Said = Pick<Doc<"agents">, "was" | "said" | "aloud">;
type Change = { pulls: Pull[]; isAfresh: boolean; heard: Fresh };

/** What this planner has heard, and this too. How the plan has it now is how it stays. */
async function withThis(ctx: MutationCtx, { world, day, heard }: Doc<"agents">, fresh: Fresh) {
  if (!fresh.wishes.length && !fresh.gone.length) return heard;
  const now: Day = await ctx.runQuery(internal.crew.dayIn, { world, day });
  return add(heard, await load(ctx, (await ctx.db.get("days", day))!), now, fresh);
}

export const change = internalMutation({
  args: {
    agent: v.id("agents"),
    pulls: v.array(pulled),
    isAfresh: v.boolean(),
    was: v.string(),
    heard: fresh,
  },
  returns: v.null(),
  handler: async (ctx, { agent: id, was, ...change }) => {
    const agent = await ctx.db.get("agents", id);
    if (!agent || !isOpen(await ctx.db.get("asks", agent.ask))) refuse(OVER);
    await put(ctx, agent, change, { was });
    return null;
  },
});

/** What a planner answers. */
export const answer = v.object({
  /** All that is true about it, in full. */
  says: v.string(),
  /** Its own line, and what the screen says under that. */
  own: v.string(),
  facts: v.string(),
  /** The words it says out loud. */
  aloud: v.string(),
  /** The plan is different now, and that can be taken back. */
  changed: v.boolean(),
  /** What comes of that when they keep it, such as who has to say yes. */
  follows: v.string(),
  /** What does work, when what they asked for does not. The rules have tried each of them. */
  offers: v.array(v.object({ says: v.string(), pulls: v.array(pulled) })),
});

const thingsOf = (pulls: Pull[]) =>
  pulls.flatMap(({ args }) => (typeof args.thing === "string" ? [args.thing] : []));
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
    const heard = less(agent.heard, overruledBy(pulls));
    const real = asAsked(await load(ctx, day), heard),
      days = { real, asked: real, now, held: asHeld(now, heard) };
    const then = pulls.length > LEVERS_PER_OFFER ? "" : after(now, pulls);
    if (typeof then === "string" || missing(days, then).length)
      refuse("That does not work any more. Ask me again.");
    const did = changes(now, then);
    if (!did.length) refuse("This plan does that already.");
    const says = doneAloud(did);
    const about = { temper: temperOf(agent).key, text: "", real, now };
    const words = inOwnWords(about, { says, changed: true, day: then, offers: [] });
    // Whoever wants only Dad asked, and taps the one way there is, still wants that.
    const asked = (agent.offered ?? []).filter((one) => !unkept(withWishes(real, [one]), then).length);
    const wishes = [...asked, ...stays(now, then, thingsOf(pulls))];
    await put(
      ctx,
      agent,
      { pulls, isAfresh: false, heard: { wishes, gone: overruledBy(pulls) } },
      { was: JSON.stringify(now), said: says, aloud: words.aloud },
    );
    return { says, ...words, changed: true, follows: followsFrom(days, then), offers: [] };
  },
});

/** What it said last, for whoever wants to hear it. Nobody can make it say anything else. */
export const answered = internalMutation({
  args: { agent: v.id("agents"), said: v.string(), aloud: v.string() },
  returns: v.null(),
  handler: async (ctx, { agent, said, aloud }) => {
    if (await ctx.db.get("agents", agent)) await ctx.db.patch("agents", agent, { said, aloud });
    return null;
  },
});

/** The plan did that already, so nothing in it changed. It counts all the same, also after the last change is taken back. */
export const agreed = internalMutation({
  args: { agent: v.id("agents"), heard: fresh, offered: v.array(wanted) },
  returns: v.null(),
  handler: async (ctx, { agent: id, heard, offered }) => {
    const agent = await ctx.db.get("agents", id);
    if (!agent || !isOpen(await ctx.db.get("asks", agent.ask))) return null;
    await ctx.db.patch("agents", id, {
      heard: await withThis(ctx, agent, heard),
      heardWas: await withThis(ctx, { ...agent, heard: agent.heardWas }, heard),
      offered: offered.length ? offered : undefined,
    });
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
    await ctx.db.patch("agents", agent._id, {
      ...{ outcome: asHeard(outcome, agent.heardWas), doing: "Put it back", was: undefined },
      ...{ heard: agent.heardWas, heardWas: undefined, offered: undefined },
    });
    return null;
  },
});

export const what = v.union(
  ...(["plan", "pitch", "answer", "own", "to", "stuck"] as const).map((one) => v.literal(one)),
);
/** The words to say out loud, and who says them. `other`: the planner it talks to, for `to`. */
export const lines = internalMutation({
  args: { ...mine, what, other: v.optional(v.string()) },
  handler: async (ctx, { world, what, other = "", ...who }): Promise<{ text: string; temper: TemperKey }> => {
    const { agent, day, outcome } = await plan(ctx, world, who, "see");
    const { key: temper, name } = temperOf(agent);
    const pitched = async () =>
      pitch(temper, await load(ctx, day), await ctx.runQuery(internal.crew.dayIn, { world, day: day._id }), {
        ...outcome,
        untrue: lookOf(agent).untrue,
      });
    const stuck = async () => {
      const opening = openingOf(await load(ctx, day));
      return opening && stuckAloud(opening);
    };
    const text =
      what === "pitch"
        ? await pitched()
        : what === "stuck"
          ? await stuck()
          : {
              answer: agent.said,
              own: agent.aloud,
              to: lineTo(temper, other),
              plan: planAloud(name, outcome.changes),
            }[what];
    if (!text) return refuse("There is nothing to say yet.");
    await atMostForAll(ctx, "speak", who.visitor ?? day._id, {
      visitor: "That is a lot of listening for one hour.",
      all: "The planners have lost their voice for today.",
      instead: "The words are on the screen.",
    });
    return { text, temper };
  },
});
