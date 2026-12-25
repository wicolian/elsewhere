import { v } from "convex/values";
import { internal } from "./_generated/api.js";
import { internalMutation } from "./_generated/server.js";
import { scope } from "./schema.js";

const BATCH = 200;

/**
 * Throw away what nobody can see any more, a batch at a time: history older than the oldest world still open here,
 * and, if this is a closed world, all its rows and everything it held.
 */
export const run = internalMutation({
  args: { scope },
  returns: v.null(),
  handler: async (ctx, { scope }) => {
    const parent = scope === "reality" ? null : scope;
    const oldest = await ctx.db
      .query("worlds")
      .withIndex("by_parent", (q) => q.eq("parent", parent).eq("state", "open"))
      .first();
    const dead = await ctx.db
      .query("history")
      .withIndex("by_seq", (q) => q.eq("scope", scope).lt("seq", oldest?.forkSeq ?? Infinity))
      .take(BATCH);
    for (const row of dead) await ctx.db.delete("history", row._id);
    let left = BATCH - dead.length;

    if (parent && (await ctx.db.get("worlds", parent))?.state !== "open") {
      const rows = await ctx.db.query("overlay").withIndex("by_table", (q) => q.eq("world", parent)).take(left);
      for (const row of rows) await ctx.db.delete("overlay", row._id);
      left -= rows.length;
      const held = await ctx.db.query("held").withIndex("by_world", (q) => q.eq("world", parent)).take(left);
      for (const row of held) await ctx.db.delete("held", row._id);
      left -= held.length;
    }
    if (left === 0) await ctx.scheduler.runAfter(0, internal.sweep.run, { scope });
    return null;
  },
});
