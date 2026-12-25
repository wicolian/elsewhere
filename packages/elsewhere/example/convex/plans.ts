// The example in the README, word for word.
import { v } from "convex/values";
import { api } from "./_generated/api";
import { mutation, query, worlds } from "./elsewhere";

export const tryIt = mutation({
  args: { courier: v.id("couriers") },
  handler: async (ctx, { courier }) => {
    const world = await worlds.open(ctx, { name: "Send Ana north" });
    await ctx.runMutation(api.shop.setLoad, { courier, load: 0, world }); // your own function, in the copy
    return world;
  },
});

export const review = query({ args: {}, handler: (ctx) => worlds.diff(ctx) }); // of the world it is asked in

export const keep = mutation({
  args: { id: v.string() },
  handler: (ctx, { id }) => worlds.merge(ctx, id), // { ok: true, changed: 1, ... } or { ok: false, clashes }
});
