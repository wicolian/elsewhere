import { v } from "convex/values";
import { api } from "./_generated/api";
import { mutation, query } from "./_generated/server";
import { worlds } from "./elsewhere";

// What things cost, counted by Convex itself. These are plain Convex functions on purpose: they fill tables and look on
// from outside. Real app code should always write through the builders in `./elsewhere`, or open worlds see the change.

// elsewhere-ignore: it measures from outside
export const fill = mutation({
  args: { zone: v.number(), rows: v.number() },
  handler: async (ctx, { zone, rows }) => {
    for (let n = 0; n < rows; n++)
      await ctx.db.insert("couriers", { name: `Courier ${n}`, zone, load: n % 100 });
  },
});

/** Remove up to 2,000 couriers and say if there may be more. */
// elsewhere-ignore: it measures from outside
export const clear = mutation({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("couriers").take(2000);
    for (const { _id } of rows) await ctx.db.delete(_id);
    return rows.length === 2000;
  },
});

/** The same write as `shop.setLoad`, without Elsewhere. */
// elsewhere-ignore: it measures from outside
export const plainSetLoad = mutation({
  args: { courier: v.id("couriers"), load: v.number() },
  handler: async (ctx, { courier, load }) => {
    await ctx.db.patch(courier, { load });
  },
});

const world = v.optional(v.string());

/** `shop.quietest`, with a number that only keeps Convex from answering out of its cache. */
export const look = query({
  args: { nonce: v.number(), zone: v.number(), count: v.number(), world },
  handler: async (ctx, { nonce: _, ...args }): Promise<number> =>
    (await ctx.runQuery(api.shop.quietest, args)).length,
});

const load = { courier: v.id("couriers"), load: v.number() };

/** Do one thing in a transaction of its own, and return how many documents it read and wrote. */
// elsewhere-ignore: it measures from outside
export const cost = mutation({
  args: {
    of: v.union(
      v.object({ do: v.literal("open") }),
      v.object({ do: v.literal("read"), zone: v.number(), count: v.number(), world }),
      v.object({ do: v.literal("plain write"), ...load }),
      v.object({ do: v.literal("write"), ...load, world }),
      v.object({ do: v.literal("refresh"), id: v.string() }),
      v.object({ do: v.literal("merge"), id: v.string() }),
    ),
  },
  handler: async (ctx, { of }): Promise<{ read: number; written: number; queries: number }> => {
    if (of.do === "open") await worlds.open(ctx, { name: "Counted" });
    if (of.do === "refresh") await worlds.refresh(ctx, of.id);
    if (of.do === "merge") await worlds.merge(ctx, of.id);
    if (of.do === "read")
      await ctx.runQuery(api.shop.quietest, { zone: of.zone, count: of.count, world: of.world });
    if (of.do === "write")
      await ctx.runMutation(api.shop.setLoad, { courier: of.courier, load: of.load, world: of.world });
    if (of.do === "plain write")
      await ctx.runMutation(api.bench.plainSetLoad, { courier: of.courier, load: of.load });
    const { documentsRead, documentsWritten, databaseQueries } = await ctx.meta.getTransactionMetrics();
    return { read: documentsRead.used, written: documentsWritten.used, queries: databaseQueries.used };
  },
});
