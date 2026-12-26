// Nobody has to close a town. It goes two days after the last visit, with all that was in it.
// elsewhere-ignore-file: a town that is swept away has no copies left
import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalMutation } from "../_generated/server";
import { DAY_LIFE_MS } from "../limits";
import { drop as dropDay } from "../sweep";
import { closeRound, openRound } from "./plans";

const TABLES = ["townGuests", "townPlans", "townRounds", "townAsks", "townNews"] as const;
const BATCH = 300;

export const look = internalMutation({
  args: { town: v.id("towns") },
  handler: async (ctx, { town: id }) => {
    const town = await ctx.db.get("towns", id);
    if (!town) return;
    const last = await ctx.db
      .query("townGuests")
      .withIndex("by_town", (q) => q.eq("town", id))
      .order("desc")
      .first();
    const ends = (last?.at ?? 0) + DAY_LIFE_MS;
    if (ends > Date.now())
      return void (await ctx.scheduler.runAt(ends, internal.team.sweep.look, { town: id }));
    const round = await openRound(ctx, id);
    if (round) await closeRound(ctx, round, null);
    await dropDay(ctx, town.day);
    await ctx.db.delete("towns", id);
    await ctx.scheduler.runAfter(0, internal.team.sweep.wipe, { town: id });
  },
});

export const wipe = internalMutation({
  args: { town: v.id("towns") },
  handler: async (ctx, { town }) => {
    let left = BATCH;
    for (const table of TABLES) {
      const rows = await ctx.db
        .query(table)
        .withIndex("by_town", (q) => q.eq("town", town))
        .take(left);
      for (const { _id } of rows) await ctx.db.delete(_id);
      left -= rows.length;
      if (left === 0) return void (await ctx.scheduler.runAfter(0, internal.team.sweep.wipe, { town }));
    }
  },
});
