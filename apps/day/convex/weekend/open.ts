// Coming in: a new weekend, a link for one more phone, and who answers for Dad.
import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { internalMutation, mutation } from "../_generated/server";
import type { MutationCtx } from "../_generated/server";
import { checkVisitor, newToken, refuse } from "../access";
import { worlds } from "../elsewhere";
import { atMostForAll, DAY_LIFE_MS } from "../limits";
import { answer, say } from "./dad";
import { enter, find, ifsOf, isOpen, movedIn, pictureOf, seat, thingsIn } from "./door";

/** So many phones for one person. */
const PHONES = 6;
export const USED = "This link was opened on another phone.";
export const NO_LINK = "There is no weekend behind this link any more.";

/** A new weekend. Whoever starts it gets both sides of it, because its Dad is made up: until somebody else takes his phone. */
// elsewhere-ignore: nobody has a what if yet in a weekend that is only just there
export const start = mutation({
  args: { visitor: v.string(), mia: v.string(), dad: v.string() },
  returns: v.null(),
  handler: async (ctx, { visitor, mia, dad }) => {
    for (const secret of [visitor, mia, dad]) checkVisitor(secret);
    if (mia === dad) refuse("Both phones need a secret of their own.");
    const [one, other] = [await seatOf(ctx, mia), await seatOf(ctx, dad)];
    if (one || other) return one?.weekend === other?.weekend ? null : refuse("One of these phones is taken.");
    await atMostForAll(ctx, "weekend", visitor, {
      visitor: "That is a lot of weekends.",
      all: "That is all the weekends we can open today.",
    });
    const weekend = await ctx.db.insert("weekends", {
      ...{ dad: "played", cake: "no", said: null, refused: 0, at: Date.now() },
    });
    await ctx.runMutation(internal.weekend.things.fresh, { weekend });
    await ctx.db.insert("weekendSeats", { weekend, person: "mia", secret: mia });
    await ctx.db.insert("weekendSeats", { weekend, person: "dad", secret: dad });
    await ctx.scheduler.runAfter(DAY_LIFE_MS, internal.weekend.open.sweep, { weekend });
    return null;
  },
});

const seatOf = (ctx: MutationCtx, secret: string) =>
  ctx.db
    .query("weekendSeats")
    .withIndex("by_secret", (q) => q.eq("secret", secret))
    .unique();

/** Somebody has the page open. That keeps the weekend, and costs a write now and then. */
// elsewhere-ignore: who is here is never part of a what if
export const here = mutation({
  args: seat,
  returns: v.null(),
  handler: async (ctx, { seat }) => {
    const found = await find(ctx, seat);
    if (found && Date.now() - found.weekend.at > DAY_LIFE_MS / 8)
      await ctx.db.patch("weekends", found.weekend._id, { at: Date.now() });
    return null;
  },
});

/** A link that opens your own side on one more phone, once. Nobody can make one for somebody else's side. */
// elsewhere-ignore: a link is never part of a what if
export const link = mutation({
  args: seat,
  returns: v.string(),
  handler: async (ctx, { seat }) => {
    const { weekend, me } = await enter(ctx, seat);
    const all = await ctx.db
      .query("weekendLinks")
      .withIndex("by_weekend", (q) => q.eq("weekend", weekend._id))
      .take(50);
    const unused = all.find(({ person, usedBy }) => person === me && usedBy === null);
    if (unused) return unused.token;
    if (all.length >= 50) refuse("That is a lot of phones. Start a new weekend.");
    const token = newToken();
    await ctx.db.insert("weekendLinks", { weekend: weekend._id, person: me, token, usedBy: null });
    return token;
  },
});

/** Open a link. The phone that opened it first can come back to it, and no other can. */
// elsewhere-ignore: who holds which phone is never part of a what if
export const come = mutation({
  args: { link: v.string(), ...seat },
  returns: v.null(),
  handler: async (ctx, { link: token, seat: secret }) => {
    checkVisitor(secret);
    const link =
      (await ctx.db
        .query("weekendLinks")
        .withIndex("by_token", (q) => q.eq("token", token))
        .unique()) ?? refuse(NO_LINK);
    if (link.usedBy === secret) return null;
    if (link.usedBy !== null) refuse(USED);
    if (await seatOf(ctx, secret)) refuse("This phone has a side already.");
    const { weekend, person } = link;
    const phones = await ctx.db
      .query("weekendSeats")
      .withIndex("by_weekend", (q) => q.eq("weekend", weekend))
      .take(20);
    if (phones.filter((one) => one.person === person).length >= PHONES)
      refuse("There are enough phones for one person.");
    await ctx.db.patch("weekendLinks", link._id, { usedBy: secret });
    await ctx.db.insert("weekendSeats", { weekend, person, secret });
    if (person === "dad") await letAnswer(ctx, weekend, "person");
    return null;
  },
});

/** Who answers for Dad: ours, or whoever holds his phone. Only Dad's side can say so. */
// elsewhere-ignore: who holds which phone is never part of a what if
export const play = mutation({
  args: { ...seat, dad: v.union(v.literal("played"), v.literal("person")) },
  returns: v.null(),
  handler: async (ctx, { seat, dad }) => {
    const { weekend, me } = await enter(ctx, seat);
    if (me !== "dad") refuse("Only Dad can do that.");
    await letAnswer(ctx, weekend._id, dad);
    return null;
  },
});

async function letAnswer(ctx: MutationCtx, id: Id<"weekends">, dad: "played" | "person") {
  const before = await ctx.db.get("weekends", id);
  if (!before || before.dad === dad) return;
  await ctx.db.patch("weekends", id, { dad, said: null });
  const open = (await ifsOf(ctx, id)).filter((one) => isOpen(one) && one.by === "mia");
  for (const one of open) {
    if (dad === "played") {
      const shown = { ...one, state: "shown" as const, yes: [] };
      await ctx.db.patch("weekendIfs", one._id, { state: "shown", yes: [] });
      await answer(ctx, shown, { ...before, dad });
      continue;
    }
    // Our Dad's yes was his. Whoever takes the phone decides for themselves, and Mia is still for what she showed.
    const picture = pictureOf(movedIn(await thingsIn(ctx, id), await thingsIn(ctx, id, one.world)));
    await ctx.db.patch("weekendIfs", one._id, { yes: [{ who: "mia", picture, skip: false }] });
  }
}

/** The weekend from the start, for every phone that has it open. */
// elsewhere-ignore: the what ifs are closed first
export const again = mutation({
  args: seat,
  returns: v.null(),
  handler: async (ctx, { seat }) => {
    const { weekend } = await enter(ctx, seat);
    await closeAll(ctx, weekend._id);
    await ctx.runMutation(internal.weekend.things.fresh, { weekend: weekend._id });
    await ctx.db.patch("weekends", weekend._id, { cake: "no", refused: 0, said: null, chat: [] });
    await say(ctx, weekend._id, "hello");
    return null;
  },
});

async function closeAll(ctx: MutationCtx, weekend: Id<"weekends">) {
  const all = await ctx.db
    .query("weekendIfs")
    .withIndex("by_weekend", (q) => q.eq("weekend", weekend))
    .collect();
  for (const one of all) {
    if (isOpen(one)) await worlds.discard(ctx, one.world);
    await ctx.db.delete("weekendIfs", one._id);
  }
}

/** Nobody has to close a weekend. It goes two days after the last visit, with all that was in it. */
// elsewhere-ignore: a weekend that is swept away has no what ifs left
export const sweep = internalMutation({
  args: { weekend: v.id("weekends") },
  handler: async (ctx, { weekend }) => {
    const row = await ctx.db.get("weekends", weekend);
    if (!row) return;
    const ends = row.at + DAY_LIFE_MS;
    if (ends > Date.now())
      return void (await ctx.scheduler.runAt(ends, internal.weekend.open.sweep, { weekend }));
    await closeAll(ctx, weekend);
    await ctx.runMutation(internal.weekend.things.wipe, { weekend });
    for (const table of ["weekendSeats", "weekendLinks", "weekendHands"] as const) {
      const rows = await ctx.db
        .query(table)
        .withIndex("by_weekend", (q) => q.eq("weekend", weekend))
        .collect();
      for (const { _id } of rows) await ctx.db.delete(table, _id);
    }
    await ctx.db.delete("weekends", weekend);
  },
});
