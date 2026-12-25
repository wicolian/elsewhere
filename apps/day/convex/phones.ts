// The phones that text for a day: which one it is, waking it when there is news, and letting it go. Letting go means that
// the number is deleted at once, and that the line goes back as soon as the last message is out.
import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { SILENCE_MS } from "./limits";
import { handBack, photon, say } from "./photon";

type Reader = Pick<QueryCtx, "db">;
const args = { phone: v.id("phones") };

export const phonesOf = (ctx: Reader, day: Id<"days">) =>
  ctx.db
    .query("phones")
    .withIndex("by_day", (q) => q.eq("day", day))
    .collect();

/** The phone of a day, once it has shown its code. */
export async function phoneOf(ctx: Reader, day: Id<"days">) {
  return (await phonesOf(ctx, day)).find(({ state }) => state === "linked") ?? null;
}

export async function phoneIn(ctx: Reader, space: string) {
  const phones = ctx.db.query("phones").withIndex("by_space", (q) => q.eq("space", space));
  return (await phones.collect()).find(({ state }) => state === "linked") ?? null;
}

/** What a phone was promised news of has happened. */
export async function wake(ctx: MutationCtx, day: Id<"days">, what: "reading" | Id<"asks">) {
  const phone = await phoneOf(ctx, day);
  if (phone?.waits !== what) return;
  const news = what === "reading" ? internal.news.read : internal.news.offer;
  await ctx.scheduler.runAfter(0, news, { phone: phone._id });
}

/** From here on nobody texts for this day with it. `goodbye` is for whoever has not heard it another way. */
export async function end(ctx: MutationCtx, phone: Doc<"phones">, goodbye: string | null) {
  const nothing = { number: null, code: null, waits: null, lead: null, offer: null };
  await ctx.db.patch("phones", phone._id, { ...nothing, state: "ending", at: Date.now() });
  if (goodbye && phone.state === "linked") await say(ctx, phone.space!, goodbye);
  await ctx.scheduler.runAfter(0, internal.phones.letGo, { phone: phone._id });
}

export async function endPhones(ctx: MutationCtx, day: Id<"days">, goodbye: string) {
  for (const phone of await phonesOf(ctx, day)) if (phone.state !== "ending") await end(ctx, phone, goodbye);
}

/** Something we said is not out yet. */
export const stillTalking = async (ctx: QueryCtx | MutationCtx, space: string) =>
  (await photon.listOutbox(ctx, { spaceId: space })).some(
    ({ status }) => status === "pending" || status === "sending",
  );

/** What is still to be done before the row can go. */
export const left = internalQuery({
  args,
  handler: async (ctx, { phone: id }) => {
    const phone = await ctx.db.get("phones", id);
    if (phone?.state !== "ending") return null;
    const { channel, assignment, space } = phone;
    // The same phone may have been linked again in the meantime. Then the line stays where it is.
    const holders = ctx.db.query("phones").withIndex("by_assignment", (q) => q.eq("assignment", assignment));
    const shared = assignment !== null && (await holders.collect()).some(({ _id }) => _id !== id);
    const isTalking = space !== null && (await stillTalking(ctx, space));
    // Somebody is being lent a line this very moment. If it is the same phone, it is this one.
    const asking = await ctx.db
      .query("phones")
      .withIndex("by_state", (q) => q.eq("state", "asking"))
      .take(50);
    return {
      channel,
      assignment: shared ? null : assignment,
      busy: isTalking || asking.some((other) => other.channel === channel),
    };
  },
});

const LOOK_AGAIN_MS = 3_000;
/** Photon tries to send a message for six minutes at most. */
const LOOKS = 120;

/** Wait until the goodbye is out, hand back the line, and forget the conversation. */
export const letGo = internalAction({
  args: { ...args, looks: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, { phone, looks = 0 }): Promise<null> => {
    const rest = await ctx.runQuery(internal.phones.left, { phone });
    if (!rest) return null;
    if (rest.busy && looks < LOOKS) {
      await ctx.scheduler.runAfter(LOOK_AGAIN_MS, internal.phones.letGo, { phone, looks: looks + 1 });
      return null;
    }
    // When this fails the row stays, and `tidy` tries again.
    if (rest.assignment) await handBack(rest.channel, rest.assignment);
    await ctx.runMutation(internal.phones.gone, { phone });
    return null;
  },
});

// elsewhere-ignore: a phone is no part of a day, so no plan has to remember it
export const gone = internalMutation({
  args,
  returns: v.null(),
  handler: async (ctx, { phone: id }): Promise<null> => {
    const phone = await ctx.db.get("phones", id);
    if (phone?.state !== "ending") return null;
    if (phone.space && !(await forget(ctx, phone.space)))
      await ctx.scheduler.runAfter(0, internal.phones.gone, { phone: id });
    else await ctx.db.delete("phones", id);
    return null;
  },
});

/** Delete a conversation, here and in the component, unless it goes on for another day. Returns whether that is done. */
async function forget(ctx: MutationCtx, space: string): Promise<boolean> {
  if (await phoneIn(ctx, space)) return true;
  for (const text of await textsIn(ctx, space)) await ctx.db.delete("texts", text._id);
  return await ctx.runMutation(components.photon.inbound.forget, { spaceId: space });
}

export const textsIn = (ctx: Reader, space: string) =>
  ctx.db
    .query("texts")
    .withIndex("by_space", (q) => q.eq("space", space))
    .collect();

/** Nobody has texted the code in time. Somebody else can have the line. */
// elsewhere-ignore: a phone is no part of a day, so no plan has to remember it
export const tooLate = internalMutation({
  args,
  returns: v.null(),
  handler: async (ctx, { phone: id }): Promise<null> => {
    const phone = await ctx.db.get("phones", id);
    if (phone?.state === "asking" || phone?.state === "waiting") await end(ctx, phone, null);
    return null;
  },
});

const QUIET = "It has been quiet here for a day, so this phone is unlinked and your number is deleted.";

/** Runs every hour. A line that nobody uses is one that somebody else could have. */
// elsewhere-ignore: a phone is no part of a day, so no plan has to remember it
export const tidy = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx): Promise<null> => {
    const since = (state: Doc<"phones">["state"], ms: number) =>
      ctx.db
        .query("phones")
        .withIndex("by_state", (q) => q.eq("state", state).lt("at", Date.now() - ms))
        .take(50);
    for (const phone of await since("linked", SILENCE_MS)) await end(ctx, phone, QUIET);
    // Photon did not take these back the first time.
    for (const { _id } of await since("ending", 10 * 60_000))
      await ctx.scheduler.runAfter(0, internal.phones.letGo, { phone: _id });
    // Somebody texted who was never linked.
    const old = await ctx.db
      .query("texts")
      .withIndex("by_creation_time", (q) => q.lt("_creationTime", Date.now() - SILENCE_MS))
      .take(50);
    for (const space of new Set(old.map((text) => text.space))) await forget(ctx, space);
    return null;
  },
});
