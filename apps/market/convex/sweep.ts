// Nothing here is kept for long. Cities that nobody has opened for a day are cleared away, a batch at a time.
import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import { stopAsk } from "./desk";
import { CITY_LIFE_MS } from "./limits";

const BATCH = 300;
const TABLES = ["isles", "dispatch", "riders", "stalls", "links", "notes", "messages", "curve", "presence", "agents"] as const;

/** Uses the plain builders on purpose: these rows belong to cities no open world is a copy of. */
export const run = internalMutation({
  args: {},
  handler: async (ctx) => {
    const old = await ctx.db.query("cities")
      .withIndex("by_awake", (q) => q.eq("awake", false).lt("realAt", Date.now() - CITY_LIFE_MS)).first();
    if (!old) return;
    let left = BATCH;
    const clear = async (rows: { _id: Parameters<typeof ctx.db.delete>[0] }[]) => {
      for (const { _id } of rows) await ctx.db.delete(_id);
      left -= rows.length;
    };
    for (const ask of await ctx.db.query("asks").withIndex("by_city", (q) => q.eq("city", old._id)).take(20)) {
      if (ask.state === "thinking" || ask.state === "ready") await stopAsk(ctx, ask);
    }
    for (const table of TABLES) if (left > 0)
      await clear(await ctx.db.query(table).withIndex("by_city" as never, (q: any) => q.eq("city", old._id)).take(left));
    if (left > 0) await clear(await ctx.db.query("orders").withIndex("by_city_done", (q) => q.eq("city", old._id)).take(left));
    // Recordings are the big rows, so only a few of them at a time.
    if (left > 0) await clear(await ctx.db.query("traces").withIndex("by_city", (q) => q.eq("city", old._id)).take(Math.min(left, 50)));
    if (left > BATCH - 1) {
      await clear(await ctx.db.query("asks").withIndex("by_city", (q) => q.eq("city", old._id)).take(left));
      await ctx.db.delete("cities", old._id);
    }
    await ctx.scheduler.runAfter(0, internal.sweep.run, {});
  },
});
