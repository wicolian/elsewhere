import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, mutation } from "./elsewhere";

export const cancel = mutation({
  args: { order: v.id("orders") },
  handler: async (ctx, { order }) => {
    const row = await ctx.db.get(order);
    if (!row) return;
    await ctx.db.patch(order, { status: "cancelled" });
    await ctx.effect("text", {
      label: `Tell ${row.customer} their ${row.dish} is cancelled`,
      payload: { to: row.customer, text: `Sorry, no ${row.dish} tonight.` },
      run: internal.orders.sendText,
    });
  },
});

export const place = mutation({
  args: { dish: v.string(), customer: v.string() },
  handler: (ctx, { dish, customer }) =>
    ctx.db.insert("orders", { dish, customer, courier: null, status: "cooking", placedAt: ctx.now() }),
});

export const sendText = internalAction({
  args: { to: v.string(), text: v.string() },
  handler: async (_ctx, args) => {
    await fetch("https://texts.example/send", { method: "POST", body: JSON.stringify(args) });
  },
});
