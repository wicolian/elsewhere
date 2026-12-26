import { v } from "convex/values";
import { mutation, query } from "./elsewhere";

export const hire = mutation({
  args: { name: v.string(), zone: v.string(), load: v.number() },
  handler: (ctx, courier) => ctx.db.insert("couriers", courier),
});

export const couriers = query({
  args: { zone: v.string() },
  handler: (ctx, { zone }) =>
    ctx.db
      .query("couriers")
      .withIndex("by_zone", (q) => q.eq("zone", zone))
      .take(20),
});

export const setLoad = mutation({
  args: { courier: v.id("couriers"), load: v.number() },
  handler: async (ctx, { courier, load }) => {
    await ctx.db.patch(courier, { load });
  },
});
