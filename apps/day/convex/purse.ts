// Money for models is set aside before a call, and what is left comes back after. Everybody shares one purse, so putting each
// cent back at once would stand in the way of whoever opens it at that moment. They wait in rows of their own instead, and
// one job counts them once a minute.
// elsewhere-ignore-file: money is spent for real, also in a copy
import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { limiter, TOP_UP } from "./limits";
import { purse } from "./schema";

const AT_ONCE = 1_000;

/** What nobody spent after all. */
export const giveBack = internalMutation({
  args: { purse, unused: v.number() },
  returns: v.null(),
  handler: async (ctx, { purse, unused }) => {
    if (unused >= 1) await ctx.db.insert("change", { purse, amount: Math.floor(unused) });
    return null;
  },
});

export const count = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const waiting = await ctx.db.query("change").take(AT_ONCE);
    for (const purse of new Set(waiting.map((one) => one.purse))) {
      const amounts = waiting.flatMap((one) => (one.purse === purse ? [one.amount] : []));
      await limiter.credit(ctx, purse, { count: amounts.reduce((sum, amount) => sum + amount, 0) });
    }
    if ((await limiter.limit(ctx, "topUp")).ok) await limiter.credit(ctx, "modelSpend", { count: TOP_UP });
    for (const { _id } of waiting) await ctx.db.delete("change", _id);
    return null;
  },
});
