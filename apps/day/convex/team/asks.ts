// People get asked once a plan is kept, and not before. They are made up, so most of them answer by themselves, and the one
// who gets the most to do waits for a visitor to answer. A no is a new fact, and the day is planned again.
// elsewhere-ignore-file: nobody is ever asked anything inside a plan
import { applyShock, changedRows, isAway, isLate, isOut, mates, problems } from "day-rules";
import type { Block, Day } from "day-rules";
import { v } from "convex/values";
import type { Infer } from "convex/values";
import { refuse } from "../access";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, mutation } from "../_generated/server";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { save } from "../rows";
import { closeRound, openRound, startRound } from "./plans";
import { dayOf, enter, guestKey, tell } from "./door";
import type { outcome } from "./tables";

const FIRST_MS = 2_500,
  NEXT_MS = 1_300;

const asksOf = (ctx: Pick<QueryCtx, "db">, town: Id<"towns">) =>
  ctx.db
    .query("townAsks")
    .withIndex("by_town", (q) => q.eq("town", town))
    .collect();

/** Somebody can't come, or comes late. */
export const trouble = mutation({
  args: { ...guestKey, who: v.string(), what: v.union(v.literal("out"), v.literal("late")) },
  returns: v.null(),
  handler: async (ctx, { who, what, ...args }) => {
    const { town, guest } = await enter(ctx, args);
    const { day } = await dayOf(ctx, town.day);
    if (!mates(day).some(({ key }) => key === who)) refuse("There is nobody like that here.");
    if (isAway(day, who)) refuse("They are out already.");
    const shock = (what === "out" ? isOut : isLate)(day, who);
    if (day.blocks.some(({ key }) => shock.blocks.some((one) => one.key === key)))
      refuse("They are late already.");
    await change(ctx, town, applyShock(day, shock));
    await tell(ctx, town._id, guest.cap, `says ${shock.says}`);
    // Nobody waits for an answer from somebody who is ill.
    for (const ask of await asksOf(ctx, town._id))
      if (what === "out" && ask.who === who && ask.state === "sent")
        await ctx.db.patch("townAsks", ask._id, { state: "replaced" });
    await startRound(ctx, town, args.visitor, shock.says);
    return null;
  },
});

/** The plans that are open are for a day that is no more, so they go first. */
async function change(ctx: MutationCtx, town: Doc<"towns">, to: Day) {
  const round = await openRound(ctx, town._id);
  if (round) await closeRound(ctx, round, null);
  const { row, day } = await dayOf(ctx, town.day);
  await save(ctx, row, day, to);
}

export async function sendAsks(
  ctx: MutationCtx,
  { _id: town }: Doc<"towns">,
  { asks, loads }: Infer<typeof outcome>,
  before: Day,
  after: Day,
) {
  const touched = new Set(changedRows(before, after).things.map(({ key }) => key));
  for (const old of await asksOf(ctx, town)) {
    const isOpen = old.state === "sent" || old.state === "held";
    if (old.state === "told" || (isOpen && old.things.some((key) => touched.has(key))))
      await ctx.db.patch("townAsks", old._id, { state: "replaced" });
  }
  const extra = (who: string) => loads.find((one) => one.who === who)?.extra ?? 0;
  const [most] = asks.filter((one) => one.asks).sort((a, b) => extra(b.who) - extra(a.who));
  let wait = FIRST_MS;
  for (const one of asks) {
    const waits = one === most;
    const ask = await ctx.db.insert("townAsks", {
      ...{ town, who: one.who, things: one.things, text: one.text, waits },
      // The supplier hears that Gia does it when Gia has said yes, and not before.
      state: one.asks ? "sent" : most ? "held" : "told",
    });
    if (!one.asks || waits) continue;
    await ctx.scheduler.runAfter(wait, internal.team.asks.play, { ask });
    wait += NEXT_MS;
  }
  await tellTheRest(ctx, town);
}

/** Those who only need to know hear it when everybody has said yes and the day works. */
async function tellTheRest(ctx: MutationCtx, id: Id<"towns">) {
  const all = await asksOf(ctx, id),
    held = all.filter(({ state }) => state === "held");
  if (!held.length || all.some(({ state }) => state === "sent")) return;
  const town = (await ctx.db.get("towns", id))!,
    { day } = await dayOf(ctx, town.day);
  if (problems(day, day).length) return;
  for (const { _id } of held) await ctx.db.patch("townAsks", _id, { state: "told" });
}

/** One of the made-up people answers for themselves. They never say no by themselves. */
export const play = internalMutation({
  args: { ask: v.id("townAsks") },
  handler: async (ctx, args) => {
    const ask = await ctx.db.get("townAsks", args.ask);
    if (ask?.state !== "sent") return;
    await ctx.db.patch("townAsks", ask._id, { state: "yes" });
    await tellTheRest(ctx, ask.town);
  },
});

/** A visitor answers for one of them. */
export const answer = mutation({
  args: { ...guestKey, ask: v.id("townAsks"), yes: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { ask: id, yes, ...args }) => {
    const { town, guest } = await enter(ctx, args);
    const ask = await ctx.db.get("townAsks", id);
    // A question of another town is no question here.
    if (ask?.town !== town._id) refuse("Nobody asked that.");
    if (ask.state !== "sent") refuse("They have answered already.");
    await ctx.db.patch("townAsks", id, { state: yes ? "yes" : "no" });
    const { day } = await dayOf(ctx, town.day);
    const { name, role } = day.people.find(({ key }) => key === ask.who)!;
    await tell(ctx, town._id, guest.cap, `answers for ${name}: ${yes ? "yes" : "no"}.`);
    if (yes) {
      await tellTheRest(ctx, town._id);
      return null;
    }
    const says = `${name} said no.`;
    // Only what is still theirs. Somebody without a day of their own has no hours to block, it just does not work out.
    const theirs = day.things.filter(
      ({ key, state, doer, with: others }) =>
        ask.things.includes(key) && state === "on" && (doer === ask.who || others.includes(ask.who)),
    );
    const blocks: Block[] = theirs.map(({ key, start, end }, i) => ({
      ...{ key: `no-${ask.who}-${key}-${day.blocks.length + i}`, who: ask.who },
      ...{ from: start, until: end, where: null, why: says, about: key },
    }));
    const next: Day =
      role === "desk"
        ? { ...day, things: day.things.map((one) => (theirs.includes(one) ? { ...one, stuck: says } : one)) }
        : { ...day, blocks: [...day.blocks, ...blocks] };
    await change(ctx, town, { ...next, wrong: says });
    if (problems(next, next).length) await startRound(ctx, town, args.visitor, says);
    return null;
  },
});
