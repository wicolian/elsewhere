// Come into a town, look around, and be seen by whoever else is there.
import { brokenIn, problems, TEAM } from "day-rules";
import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { mutation as plain, query as plainQuery } from "../_generated/server";
import type { MutationCtx } from "../_generated/server";
import { checkVisitor, newToken, refuse } from "../access";
import { begin } from "../days";
import { query } from "../elsewhere";
import { atMostForAll, DAY_LIFE_MS } from "../limits";
import { dayOf, enter, guestKey, guestOf, tell, token, townOf } from "./door";
import { closeRound, openRound } from "./plans";
import { way } from "./tables";
import { drop as dropDay } from "../sweep";

/** So many different caps there are, and so many people see each other. */
const CAPS = 8,
  GUESTS = 40,
  SEEN = 12;
/** Somebody who has said nothing for this long has gone. The page says that it is open more often than that. */
const GONE_MS = 45_000;
/** Nobody needs to see a hand move more often than this. */
const MOVE_MS = 400;

const newDay = async (ctx: MutationCtx) =>
  (await begin(ctx, { visitor: null, account: null, sample: null, midnight: 0 }, TEAM.day))._id;

/** A fresh team, and the link everybody comes in with. */
// elsewhere-ignore: nobody has a plan yet for a town that is only just there
export const open = plain({
  args: { visitor: v.string() },
  returns: v.string(),
  handler: async (ctx, { visitor }) => {
    checkVisitor(visitor);
    await atMostForAll(ctx, "town", visitor, {
      visitor: "That is a lot of new towns.",
      all: "That is all the towns we can open today.",
    });
    const link = newToken();
    const town = await ctx.db.insert("towns", { token: link, day: await newDay(ctx) });
    await ctx.scheduler.runAfter(DAY_LIFE_MS, internal.team.sweep.look, { town });
    return link;
  },
});

/** Somebody comes in, or says that they are still there. Tells the page what time it is here. */
// elsewhere-ignore: who is in a town is never part of a plan
export const here = plain({
  args: guestKey,
  returns: v.number(),
  handler: async (ctx, { town: link, visitor }) => {
    checkVisitor(visitor);
    const { _id: town } = await townOf(ctx, link),
      at = Date.now();
    const guest = await guestOf(ctx, town, visitor);
    if (guest) {
      await ctx.db.patch("townGuests", guest._id, { at, left: false });
      return at;
    }
    const all = await ctx.db
      .query("townGuests")
      .withIndex("by_town", (q) => q.eq("town", town))
      .take(GUESTS);
    if (all.length >= GUESTS) refuse("This town is full. Open one of your own.");
    const taken = new Set(all.filter((one) => !one.left && one.at > at - GONE_MS).map(({ cap }) => cap));
    const free = Array.from({ length: CAPS }, (_, cap) => cap).filter((cap) => !taken.has(cap));
    const cap = free[0] ?? all.length % CAPS;
    await ctx.db.insert("townGuests", {
      town,
      visitor,
      cap,
      x: null,
      y: null,
      looksAt: null,
      at,
      left: false,
    });
    return at;
  },
});

/** Where somebody points, and which plan they have open. */
// elsewhere-ignore: who is in a town is never part of a plan
export const point = plain({
  args: {
    ...guestKey,
    x: v.union(v.number(), v.null()),
    y: v.union(v.number(), v.null()),
    looksAt: v.union(way, v.null()),
  },
  returns: v.null(),
  handler: async (ctx, { town: link, visitor, x, y, looksAt }) => {
    const { _id: town } = await townOf(ctx, link);
    const guest = await guestOf(ctx, town, visitor),
      at = Date.now();
    if (!guest) return null;
    // A hand may be a moment behind. Which plan they look at may not.
    if (looksAt === guest.looksAt && at - guest.at < MOVE_MS) return null;
    const inside = (n: number | null) => (n === null || Number.isNaN(n) ? null : Math.min(1, Math.max(0, n)));
    await ctx.db.patch("townGuests", guest._id, { x: inside(x), y: inside(y), looksAt, at, left: false });
    return null;
  },
});

// elsewhere-ignore: who is in a town is never part of a plan
export const leave = plain({
  args: guestKey,
  returns: v.null(),
  handler: async (ctx, { town: link, visitor }) => {
    const { _id: town } = await townOf(ctx, link);
    const guest = await guestOf(ctx, town, visitor);
    // The cap stays theirs for when they come back.
    if (guest) await ctx.db.patch("townGuests", guest._id, { left: true, x: null, y: null, looksAt: null });
    return null;
  },
});

/** Everybody who was here lately. The page drops whoever has been quiet for `goneAfter`. */
// elsewhere-ignore: who is in a town is never part of a plan
export const guests = plainQuery({
  args: guestKey,
  handler: async (ctx, { town: link, visitor }) => {
    const { _id: town } = await townOf(ctx, link);
    const all = await ctx.db
      .query("townGuests")
      .withIndex("by_town", (q) => q.eq("town", town))
      .order("desc")
      .take(SEEN);
    return {
      goneAfter: GONE_MS,
      all: all
        .filter(({ left }) => !left)
        .map(({ _id, cap, x, y, looksAt, at, visitor: whose }) => {
          return { id: _id, cap, x, y, looksAt, at, you: whose === visitor };
        }),
    };
  },
});

/** Everybody's day in one place, for real or as one plan would make it. */
export const view = query({
  args: token,
  handler: async (ctx, { town: link }) => {
    const town = await townOf(ctx, link),
      { day } = await dayOf(ctx, town.day);
    return {
      name: TEAM.name,
      day,
      problems: problems(day, day).map(({ says }) => says),
      broken: [...brokenIn(day)],
    };
  },
});

/** The whole day from the start, for everybody in there. */
// elsewhere-ignore: the plans are closed first
export const again = plain({
  args: guestKey,
  returns: v.null(),
  handler: async (ctx, args) => {
    const { town, guest } = await enter(ctx, args);
    const round = await openRound(ctx, town._id);
    if (round) await closeRound(ctx, round, null);
    await dropDay(ctx, town.day);
    await ctx.db.patch("towns", town._id, { day: await newDay(ctx) });
    for (const table of ["townPlans", "townAsks", "townRounds"] as const) await clear(ctx, table, town._id);
    await tell(ctx, town._id, guest.cap, "started the day over.");
    return null;
  },
});

async function clear(
  ctx: MutationCtx,
  table: "townPlans" | "townAsks" | "townRounds",
  town: Doc<"towns">["_id"],
) {
  const rows = await ctx.db
    .query(table)
    .withIndex("by_town", (q) => q.eq("town", town))
    .collect();
  for (const { _id } of rows) await ctx.db.delete(_id);
}
