import { v } from "convex/values";
import { api } from "./_generated/api";
import { mutation, query, worlds } from "./elsewhere";

export const tryIt = mutation({
  args: { courier: v.id("couriers") },
  handler: async (ctx, { courier }) => {
    const world = await worlds.open(ctx, { name: "Give Ana a break" });
    // Your own function, as it is. The last argument says where it runs.
    await ctx.runMutation(api.shop.setLoad, { courier, load: 0, world });
    return world;
  },
});

/** What the world it is asked in has changed so far. */
export const review = query({ args: {}, handler: (ctx) => worlds.diff(ctx) });

export const keep = mutation({
  args: { id: v.string() },
  handler: (ctx, { id }) => worlds.merge(ctx, id),
});

export const drop = mutation({
  args: { id: v.string() },
  handler: (ctx, { id }) => worlds.discard(ctx, id),
});
