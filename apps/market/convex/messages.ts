import { v } from "convex/values";
import { justFinished, load } from "./city";
import { internalMutation } from "./elsewhere";

/** Send a text or a refund. The customers are pretend, so it lands on the city's own message list.
 *  Runs only in reality: inside a world the call that leads here is held until the merge. */
export const deliver = internalMutation({
  args: {
    city: v.id("cities"), kind: v.union(v.literal("text"), v.literal("refund")), text: v.string(),
    to: v.array(v.object({ order: v.string(), home: v.string(), customer: v.string(), coins: v.number() })),
  },
  returns: v.null(),
  handler: async (ctx, { city, kind, to, text }) => {
    const row = await ctx.db.get("cities", city);
    if (!row) return null;
    // The plan may be a few minutes old. Whoever has been fed since then needs neither an apology nor a refund.
    const orders = [...(await load(ctx, row, ["orders"])).state.orders, ...await justFinished(ctx, row)];
    const state = new Map(orders.map((order) => [order.key, order.state]));
    for (const { order, home, customer } of to) {
      const now = state.get(order);
      if (kind === "refund" ? now === "lost" : now && now !== "done")
        await ctx.db.insert("messages", { city, at: row.minute, to: customer, home, text });
    }
    return null;
  },
});
