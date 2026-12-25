import { v } from "convex/values";
import { internal } from "./_generated/api.js";
import type { Id } from "./_generated/dataModel.js";
import { internalMutation, type QueryCtx } from "./_generated/server.js";
import { scope } from "./schema.js";
import type { Scope } from "./scope.js";

const BATCH = 200;
/** What became of a world can be asked for this long. */
const REMEMBER_MS = 7 * 24 * 60 * 60_000;

/**
 * Throw away what nobody can see any more, a batch at a time: history from before every
 * open world that looks back to it, and, if this is a closed world, all its rows and everything it held.
 */
export const run = internalMutation({
  args: { scope },
  returns: v.null(),
  handler: async (ctx, { scope }) => {
    const oldest = await oldestEpochInUse(ctx, scope);
    const dead = await ctx.db
      .query("history")
      .withIndex("by_epoch", (q) => q.eq("scope", scope).lt("epoch", oldest))
      .take(BATCH);
    for (const row of dead) await ctx.db.delete("history", row._id);
    let left = BATCH - dead.length;

    if (scope !== "reality" && (await ctx.db.get("worlds", scope))?.state !== "open") {
      const rows = await ctx.db
        .query("overlay")
        .withIndex("by_table", (q) => q.eq("world", scope))
        .take(left);
      for (const row of rows) await ctx.db.delete("overlay", row._id);
      left -= rows.length;
      const held = await ctx.db
        .query("held")
        .withIndex("by_world", (q) => q.eq("world", scope))
        .take(left);
      for (const row of held) await ctx.db.delete("held", row._id);
      left -= held.length;
    }
    if (left === 0) await ctx.scheduler.runAfter(0, internal.sweep.run, { scope });
    return null;
  },
});

/** Runs once a day. A world that closed long ago is a row nobody asks for, and an app may open thousands of worlds a day. */
export const forget = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const old = await ctx.db
      .query("worlds")
      .withIndex("by_closed", (q) => q.gt("closedAt", 0).lt("closedAt", Date.now() - REMEMBER_MS))
      .take(BATCH);
    for (const { _id } of old) await ctx.db.delete("worlds", _id);
    if (old.length === BATCH) await ctx.scheduler.runAfter(0, internal.sweep.forget, {});
    return null;
  },
});

/** A refreshed world has moved on, but worlds opened from it before may still look back. So ask all of them. */
async function oldestEpochInUse(ctx: QueryCtx, scope: Scope) {
  let oldest = Infinity;
  const below: Scope[] = [scope];
  for (const above of below) {
    const parent: Id<"worlds"> | null = above === "reality" ? null : above;
    const worlds = ctx.db
      .query("worlds")
      .withIndex("by_parent_state", (q) => q.eq("parent", parent).eq("state", "open"));
    for await (const { _id, forks } of worlds) {
      oldest = Math.min(oldest, forks.find((fork) => fork.scope === scope)!.epoch);
      below.push(_id);
    }
  }
  return oldest;
}
