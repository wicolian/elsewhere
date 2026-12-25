// "Text it from your phone": what the page of a day needs to link one. Nobody can be texted out of the blue. The person
// says which phone is theirs, gets a number to text and three words, and it is their own first text that makes the link.
import { v } from "convex/values";
import { enter, key, newToken, refuse } from "./access";
import { internal } from "./_generated/api";
import { action, internalMutation, mutation, query } from "./_generated/server";
import { atMost, CODE_LIFE_MS } from "./limits";
import { end, endPhones, phonesOf } from "./phones";
import { borrow, channels, handBack } from "./photon";
import type { Line } from "./photon";
import { channel } from "./schema";
import { firstWords, newCode, numberIn } from "./texts";

/** The apps a day can be texted from. The page says nothing about texting when there are none. */
export const on = query({ args: {}, returns: v.array(channel), handler: () => channels() });

/** The phone of a day, for the person whose day it is. Never its number: they know it, and nobody else has to. */
export const link = query({
  args: { day: v.id("days"), ...key },
  returns: v.union(
    v.null(),
    v.object({ state: v.literal("linked"), channel }),
    v.object({ state: v.literal("waiting"), channel, line: v.string(), words: v.string() }),
  ),
  handler: async (ctx, { day: id, ...who }) => {
    const { day, owner } = await enter(ctx, id, who, "see");
    if (!owner) return null;
    const phones = await phonesOf(ctx, day._id);
    // While a second phone is being linked, that is what the page is about.
    const next = phones.find(({ state }) => state === "waiting");
    if (next)
      return {
        state: "waiting" as const,
        channel: next.channel,
        line: next.line!,
        words: firstWords(next.code!),
      };
    const now = phones.find(({ state }) => state === "linked");
    return now ? { state: "linked" as const, channel: now.channel } : null;
  },
});

export const pair = action({
  args: { day: v.id("days"), ...key, channel, number: v.string() },
  returns: v.null(),
  handler: async (ctx, args): Promise<null> => {
    const number =
      numberIn(args.number) ?? refuse("Write the number with its country code, like +44 7700 900123.");
    const { phone, line } = await ctx.runMutation(internal.texting.begin, { ...args, number });
    if (line) return null;
    let lent: Line | null = null;
    try {
      lent = await borrow(args.channel, number, phone);
    } finally {
      const taken = await ctx.runMutation(internal.texting.given, { phone, lent });
      // The day was deleted while we were asking.
      if (lent && !taken) await handBack(args.channel, lent.assignment);
    }
    return null;
  },
});

/** Write down which phone it will be, before anybody outside is asked for anything. */
// elsewhere-ignore: a phone is no part of a day, so no plan has to remember it
export const begin = internalMutation({
  args: { day: v.id("days"), ...key, channel, number: v.string() },
  returns: v.object({ phone: v.id("phones"), line: v.union(v.string(), v.null()) }),
  handler: async (ctx, { day: id, channel, number, ...who }) => {
    const { day } = await enter(ctx, id, who, "change");
    if (!channels().includes(channel)) refuse("Texting is not switched on here.");
    if (day.sample) refuse("A sample day cannot be texted. Make a day of your own first.");
    await atMost(
      ctx,
      "pairPerVisitor",
      day.account ?? day.visitor ?? day._id,
      "That is a lot of phones for one hour. Try again later.",
    );
    await atMost(
      ctx,
      "pairPerDay",
      undefined,
      "Every number we have was given out today. Try again tomorrow.",
    );
    // The phone that is linked now stays until the new one has shown its code.
    for (const phone of await phonesOf(ctx, day._id))
      if (phone.state === "asking" || phone.state === "waiting") await end(ctx, phone, null);
    // Photon lends a phone one line. If this one has it already, for whatever day, it is the same line.
    const same = (
      await ctx.db
        .query("phones")
        .withIndex("by_number", (q) => q.eq("number", number))
        .collect()
    ).find((phone) => phone.channel === channel && phone.assignment !== null);
    const phone = await ctx.db.insert("phones", {
      day: day._id,
      channel,
      number,
      state: same ? "waiting" : "asking",
      code: newCode(),
      line: same?.line ?? null,
      assignment: same?.assignment ?? null,
      space: null,
      look: newToken(),
      waits: null,
      lead: null,
      offer: null,
      at: Date.now(),
    });
    await ctx.scheduler.runAfter(CODE_LIFE_MS, internal.phones.tooLate, { phone });
    return { phone, line: same?.line ?? null };
  },
});

/** The line has come, or there is none. Returns whether anybody still wants it. */
// elsewhere-ignore: a phone is no part of a day, so no plan has to remember it
export const given = internalMutation({
  args: {
    phone: v.id("phones"),
    lent: v.union(v.null(), v.object({ assignment: v.string(), line: v.string() })),
  },
  returns: v.boolean(),
  handler: async (ctx, { phone: id, lent }) => {
    const phone = await ctx.db.get("phones", id);
    if (phone?.state !== "asking") return false;
    if (lent) await ctx.db.patch("phones", id, { ...lent, state: "waiting", at: Date.now() });
    else await ctx.db.delete("phones", id);
    return true;
  },
});

// elsewhere-ignore: a phone is no part of a day, so no plan has to remember it
export const unlink = mutation({
  args: { day: v.id("days"), ...key },
  returns: v.null(),
  handler: async (ctx, { day: id, ...who }) => {
    const { day } = await enter(ctx, id, who, "change");
    await endPhones(ctx, day._id, "Unlinked on your day's page, and your number is deleted.");
    return null;
  },
});
