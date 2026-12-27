// Coming in: a new weekend, a link for one more phone, and who answers for Dad.
import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, mutation } from "../_generated/server";
import type { MutationCtx } from "../_generated/server";
import { checkVisitor, newToken, refuse } from "../access";
import { worlds } from "../elsewhere";
import { atMostForAll, DAY_LIFE_MS } from "../limits";
import { answer, say } from "./dad";
import { wipeFilms } from "./film";
import { enter, find, ifsOf, isOpen, movedIn, pictureOf, seat, thingsIn } from "./door";

/** So many phones for one person. */
const PHONES = 6;
/** A phone that came over a link is gone when nobody has heard of it for this long, or this soon after its page was closed. */
export const SILENT_MS = 40_000,
  LEFT_MS = 4_000;
/** And so many links for one weekend. */
const LINKS = 50;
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
    if (!found) return null;
    const { weekend } = found;
    if (Date.now() - weekend.at > DAY_LIFE_MS / 8)
      await ctx.db.patch("weekends", weekend._id, { at: Date.now() });
    const link = await linkOf(ctx, weekend._id, seat);
    if (link) await hear(ctx, link);
    return null;
  },
});

/** A page that came over a link is being closed. When it was only opened again, it says so before anybody notices. */
// elsewhere-ignore: who is here is never part of a what if
export const leave = mutation({
  args: seat,
  returns: v.null(),
  handler: async (ctx, { seat }) => {
    const found = await find(ctx, seat);
    const link = found && (await linkOf(ctx, found.weekend._id, seat));
    if (!link) return null;
    await ctx.db.patch("weekendLinks", link._id, { heardAt: Date.now() - SILENT_MS + LEFT_MS });
    await ctx.scheduler.runAfter(LEFT_MS, internal.weekend.open.listenFor, { link: link._id, isLast: true });
    return null;
  },
});

/** The link that a phone came over. Whoever began the weekend has none, and is not listened for. */
const linkOf = async (ctx: MutationCtx, weekend: Id<"weekends">, secret: string) =>
  (
    await ctx.db
      .query("weekendLinks")
      .withIndex("by_weekend", (q) => q.eq("weekend", weekend))
      .take(LINKS)
  ).find(({ usedBy }) => usedBy === secret);

/** A phone is here. When it was gone, its person has their side back. */
async function hear(ctx: MutationCtx, { _id, weekend, person, usedBy }: Doc<"weekendLinks">) {
  await ctx.db.patch("weekendLinks", _id, { heardAt: Date.now() });
  const seat = await seatOf(ctx, usedBy!);
  if (!seat?.away) return;
  await ctx.db.patch("weekendSeats", seat._id, { away: false });
  await ctx.scheduler.runAfter(SILENT_MS, internal.weekend.open.listenFor, { link: _id, isLast: false });
  if (person === "dad" && (await ctx.db.get("weekends", weekend))?.standsIn)
    await letAnswer(ctx, weekend, "person");
}

/** Nothing heard of a phone for a while: it is gone. When it was the last one of Dad's, our Dad stands in for him. */
// elsewhere-ignore: who is here is never part of a what if
export const listenFor = internalMutation({
  args: { link: v.id("weekendLinks"), isLast: v.boolean() },
  handler: async (ctx, { link: id, isLast }) => {
    const link = await ctx.db.get("weekendLinks", id);
    const seat = link?.usedBy && (await seatOf(ctx, link.usedBy));
    if (!link || !seat || seat.away) return;
    const until = (link.heardAt ?? 0) + SILENT_MS;
    if (until > Date.now()) {
      if (!isLast) await ctx.scheduler.runAt(until, internal.weekend.open.listenFor, { link: id, isLast });
      return;
    }
    await ctx.db.patch("weekendSeats", seat._id, { away: true });
    const { weekend, person } = link;
    const others = await ctx.db
      .query("weekendLinks")
      .withIndex("by_weekend", (q) => q.eq("weekend", weekend))
      .take(LINKS);
    const isHere = await Promise.all(
      others.map(
        async (one) =>
          one.person === person && !!one.usedBy && (await seatOf(ctx, one.usedBy))?.away === false,
      ),
    );
    if (person !== "dad" || isHere.some(Boolean)) return;
    const now = await ctx.db.get("weekends", weekend);
    if (now?.dad !== "person" || now.isHere) return;
    await letAnswer(ctx, weekend, "played");
    await ctx.db.patch("weekends", weekend, { standsIn: true });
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
      .take(LINKS);
    const unused = all.find(({ person, usedBy }) => person === me && usedBy === null);
    if (unused) return unused.token;
    if (all.length >= LINKS) refuse("That is a lot of phones. Start a new weekend.");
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
    if (phones.filter((one) => one.person === person && !one.away).length >= PHONES || phones.length >= 20)
      refuse("There are enough phones for one person.");
    await ctx.db.patch("weekendLinks", link._id, { usedBy: secret, heardAt: Date.now() });
    await ctx.db.insert("weekendSeats", { weekend, person, secret, away: false });
    await ctx.scheduler.runAfter(SILENT_MS, internal.weekend.open.listenFor, {
      link: link._id,
      isLast: false,
    });
    if (person === "dad") await letAnswer(ctx, weekend, "person");
    return null;
  },
});

/** Who answers for Dad: ours, or whoever holds his phone. Only Dad's side can say so. */
// elsewhere-ignore: who holds which phone is never part of a what if
export const play = mutation({
  args: {
    ...seat,
    dad: v.union(v.literal("played"), v.literal("person")),
    /** It is the person who began the weekend, and not the one with the other phone. */
    isHere: v.optional(v.boolean()),
  },
  returns: v.null(),
  handler: async (ctx, { seat, dad, isHere }) => {
    const { weekend, me } = await enter(ctx, seat);
    if (me !== "dad") refuse("Only Dad can do that.");
    await letAnswer(ctx, weekend._id, dad, isHere);
    return null;
  },
});

async function letAnswer(ctx: MutationCtx, id: Id<"weekends">, dad: "played" | "person", isHere = false) {
  const before = await ctx.db.get("weekends", id);
  if (!before) return;
  // Whoever says who answers has decided it, also for when his phone comes back.
  if (before.standsIn || !!before.isHere !== isHere)
    await ctx.db.patch("weekends", id, { standsIn: false, isHere });
  if (before.dad === dad) return;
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
    await wipeFilms(ctx, weekend);
    await ctx.db.delete("weekends", weekend);
  },
});
