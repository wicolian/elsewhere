import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query } from "./elsewhere";

export const zone = query({
  args: { zone: v.number() },
  handler: (ctx, { zone }) => ctx.db.query("couriers").withIndex("by_zone", (q) => q.eq("zone", zone)).collect(),
});
export const quietest = query({
  args: { zone: v.number(), count: v.number() },
  handler: (ctx, { zone, count }) => ctx.db.query("couriers").withIndex("by_zone", (q) => q.eq("zone", zone)).take(count),
});
export const setLoad = mutation({
  args: { courier: v.id("couriers"), load: v.number() },
  handler: async (ctx, { courier, load }) => {
    await ctx.db.patch(courier, { load });
  },
});
