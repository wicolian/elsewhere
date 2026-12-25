import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

export const begin = mutation({
  args: { name: v.string() },
  returns: v.id("tallies"),
  handler: (ctx, { name }) => ctx.db.insert("tallies", { name, count: 0 }),
});

/** Fails for a tally that nobody began. */
export const add = mutation({
  args: { tally: v.id("tallies") },
  returns: v.object({ tally: v.id("tallies"), count: v.number() }),
  handler: async (ctx, { tally }) => {
    const { count } = (await ctx.db.get(tally))!;
    await ctx.db.patch(tally, { count: count + 1 });
    return { tally, count: count + 1 };
  },
});

export const all = query({
  args: {},
  returns: v.array(v.object({ id: v.string(), name: v.string(), count: v.number() })),
  handler: async (ctx) =>
    (await ctx.db.query("tallies").collect()).map(({ _id: id, name, count }) => ({ id, name, count })),
});
