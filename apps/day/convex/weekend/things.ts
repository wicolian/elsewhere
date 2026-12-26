// The things of a weekend. These are the functions that run inside a what if as well as for real, and nothing in them knows which.
import { v } from "convex/values";
import { refuse } from "../access";
import { internalMutation, internalQuery } from "../elsewhere";
import { NO_WEEKEND } from "./door";
import { START } from "./fit";
import { person } from "./tables";

const weekend = v.id("weekends");

export const all = internalQuery({
  args: { weekend },
  handler: (ctx, { weekend }) =>
    ctx.db
      .query("weekendThings")
      .withIndex("by_weekend", (q) => q.eq("weekend", weekend))
      .collect(),
});

export const put = internalMutation({
  args: { thing: v.id("weekendThings"), at: v.number() },
  handler: async (ctx, { thing, at }) => {
    if (!(await ctx.db.get("weekendThings", thing))) refuse(NO_WEEKEND);
    await ctx.db.patch("weekendThings", thing, { at });
  },
});

export const skip = internalMutation({
  args: { things: v.array(v.id("weekendThings")), off: v.boolean() },
  handler: async (ctx, { things, off }) => {
    for (const thing of things)
      if (await ctx.db.get("weekendThings", thing)) await ctx.db.patch("weekendThings", thing, { off });
  },
});

export const add = internalMutation({
  args: {
    weekend,
    name: v.string(),
    toy: v.string(),
    who: v.array(person),
    by: person,
    at: v.number(),
    minutes: v.number(),
  },
  handler: async (ctx, thing) => void (await ctx.db.insert("weekendThings", { ...thing, off: false })),
});

/** The weekend as it was on the first day of it. */
export const fresh = internalMutation({
  args: { weekend },
  handler: async (ctx, { weekend }) => {
    const old = await ctx.db
      .query("weekendThings")
      .withIndex("by_weekend", (q) => q.eq("weekend", weekend))
      .collect();
    for (const { _id } of old) await ctx.db.delete("weekendThings", _id);
    for (const thing of START)
      await ctx.db.insert("weekendThings", { weekend, ...thing, by: null, off: false });
  },
});

export const wipe = internalMutation({
  args: { weekend },
  handler: async (ctx, { weekend }) => {
    const old = await ctx.db
      .query("weekendThings")
      .withIndex("by_weekend", (q) => q.eq("weekend", weekend))
      .collect();
    for (const { _id } of old) await ctx.db.delete("weekendThings", _id);
  },
});
