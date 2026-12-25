import { v } from "convex/values";
import { mutation, query } from "./_generated/server.js";
import { keep, whole } from "./big.js";
import { openWorld } from "./scope.js";

// What the functions of a world looked at. Only the client knows how to read it.

/** Keep it, if this world was opened to be checked. */
export const note = mutation({
  args: { world: v.id("worlds"), reads: v.array(v.any()) },
  returns: v.null(),
  handler: async (ctx, { world, reads }) => {
    if ((await openWorld(ctx, world)).readsKey)
      await ctx.db.insert("reads", { world, reads: await keep(ctx, reads) });
    return null;
  },
});

/** Who knows this runs in the world, and may be told what a query looked at. */
export const key = query({
  args: { world: v.id("worlds") },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, { world }) => (await openWorld(ctx, world)).readsKey ?? null,
});

/** Everything that was noted, oldest first. */
export const list = query({
  args: { world: v.id("worlds") },
  returns: v.array(v.array(v.any())),
  handler: async (ctx, { world }) => {
    const notes = await ctx.db
      .query("reads")
      .withIndex("by_world", (q) => q.eq("world", world))
      .collect();
    return await Promise.all(notes.map(async ({ reads }) => (await whole(ctx, reads)) as unknown[]));
  },
});
