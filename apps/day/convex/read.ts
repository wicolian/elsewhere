// Turning words into a day. The rules read them first, and the browser has shown what they made of it. Only when they were
// not sure of something a model reads them too. The words are deleted as soon as that is done.
import type { Day } from "day-rules";
import type { MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import { enter, key, refuse } from "./access";
import type { Who } from "./access";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { env, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { tellDay } from "./brief";
import { openAsk, stopAsk } from "./desk";
import { atMost, limiter, READ_MS, SPEND_PER_READING } from "./limits";
import { wake } from "./phones";
import { byRules, hear, takeIn, together } from "./reading";
import type { Found } from "./reading";
import { load, save } from "./rows";
import { found } from "./schema";
import { TEXT_CHARS } from "./sizes";

type What = Doc<"readings">["what"];

/** Whether a model helps out where the rules understand nothing. Without one there is no point in sending such words. */
export const helped = query({ args: {}, returns: v.boolean(), handler: async () => !!env.AGENT_MODEL });

// elsewhere-ignore: the plans of this day are closed first, and people's words must not live on in one
export const day = mutation({
  args: { day: v.id("days"), ...key, text: v.string() },
  returns: v.null(),
  handler: (ctx, { day: id, text, ...who }) => listen(ctx, id, who, text, "day"),
});

export async function listen(
  ctx: MutationCtx,
  id: Id<"days">,
  who: Who,
  given: string,
  what: What,
): Promise<null> {
  const { day } = await enter(ctx, id, who, "change");
  const text = given.trim();
  if (!text) refuse("Say something first.");
  if (text.length > TEXT_CHARS) refuse(`Keep it under ${TEXT_CHARS} letters.`);
  await atMost(
    ctx,
    "readPerVisitor",
    day.account ?? day.visitor ?? day._id,
    "That is a lot to read for one hour.",
  );
  await atMost(ctx, "readPerDay", undefined, "We have read all we can today.");
  // Plans for the day as it was a minute ago are of no use to anybody.
  const ask = await openAsk(ctx, day._id);
  if (ask) await stopAsk(ctx, ask);
  for (const old of await ctx.db
    .query("readings")
    .withIndex("by_day", (q) => q.eq("day", day._id))
    .collect())
    await ctx.db.delete("readings", old._id);

  const reading = await ctx.db.insert("readings", { day: day._id, what, text, unsure: [] });
  const {
    found: { unsure },
  } = byRulesOf(await load(ctx, day), text);
  if (
    !unsure.length ||
    !env.AGENT_MODEL ||
    !(await limiter.limit(ctx, "modelSpend", { count: SPEND_PER_READING })).ok
  ) {
    await finish(ctx, reading, null);
    return null;
  }
  // The words stay in their row. An argument of a scheduled function would be kept for days.
  await ctx.scheduler.runAfter(0, internal.hear.words, { reading });
  await ctx.scheduler.runAfter(READ_MS, internal.read.done, { reading, more: null });
  return null;
}

const byRulesOf = (day: Day, text: string) => byRules(day, hear(day, text));

/** What a model needs to know to go on from where the rules stopped. */
export const brief = internalQuery({
  args: { reading: v.id("readings") },
  handler: async (ctx, { reading }) => {
    const row = await ctx.db.get("readings", reading);
    const day = row && (await ctx.db.get("days", row.day));
    if (!day || row.text === null) return null;
    const now = await load(ctx, day);
    return { what: row.what, text: row.text, day: tellDay(now), ...byRulesOf(now, row.text) };
  },
});

/** The model has read it, or has not in time. Whichever comes first counts. */
// elsewhere-ignore: the plans of this day are closed already, and people's words must not live on in one
export const done = internalMutation({
  args: { reading: v.id("readings"), more: v.union(found, v.null()) },
  handler: (ctx, { reading, more }) => finish(ctx, reading, more),
});

async function finish(ctx: MutationCtx, id: Id<"readings">, more: Found | null) {
  const reading = await ctx.db.get("readings", id);
  const row = reading && (await ctx.db.get("days", reading.day));
  if (!row || reading.text === null) return;
  const before = await load(ctx, row),
    sure = byRulesOf(before, reading.text);
  const { day, unsure, changed } = takeIn(before, more ? together(sure, more) : sure.found);
  await save(ctx, row, before, day);
  if (!changed && !unsure.length)
    unsure.push(
      reading.what === "day"
        ? "I could not find anything to do in that. Try something like: dentist at 11, lunch with Dad at 1."
        : "I could not make out what changed. Say who can't do what, or what has a new time.",
    );
  if (unsure.length) await ctx.db.patch("readings", id, { text: null, unsure });
  else await ctx.db.delete("readings", id);
  await wake(ctx, row._id, "reading");
}
