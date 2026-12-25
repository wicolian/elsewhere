import { v } from "convex/values";
import { api, components } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { action, mutation, query } from "./elsewhere";

const { marks } = components.tally;

export const all = query({ args: { of: v.null() }, handler: (ctx) => ctx.runQuery(marks.all, {}) });

/** An order whose text has the id of a tally of its own, made by another component, and a first mark on it. */
export const order = mutation({
  args: { name: v.string() },
  handler: async (ctx, { name }): Promise<{ order: Id<"orders">; tally: string }> => {
    const order = await ctx.db.insert("orders", {
      dish: "",
      courier: null,
      status: "cooking",
      placedAt: ctx.now(),
      together: [],
    });
    const tally = await ctx.runMutation(marks.begin, { name: name || order });
    await ctx.runMutation(marks.add, { tally });
    await ctx.db.patch(order, { dish: tally });
    return { order, tally };
  },
});

export const add = mutation({
  args: { tally: v.string() },
  handler: async (ctx, { tally }) => (await ctx.runMutation(marks.add, { tally })).count,
});

export const addTwice = action({
  args: { tally: v.string() },
  handler: async (ctx, { tally }): Promise<number[]> => [
    (await ctx.runMutation(marks.add, { tally })).count,
    await ctx.runMutation(api.tallies.add, { tally }),
  ],
});
