import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, mutation, query } from "./elsewhere";

export const couriers = query({
  args: { zone: v.string() },
  handler: (ctx, { zone }) =>
    ctx.db
      .query("couriers")
      .withIndex("by_zone", (q) => q.eq("zone", zone))
      .take(20),
});

export const setLoad = mutation({
  args: { courier: v.id("couriers"), load: v.number() },
  handler: async (ctx, { courier, load }) => {
    await ctx.db.patch(courier, { load });
  },
});

export const cancel = mutation({
  args: { order: v.id("orders") },
  handler: async (ctx, { order }) => {
    const row = await ctx.db.get(order);
    if (!row) return;
    await ctx.db.patch(order, { status: "cancelled" });
    await ctx.effect("text", {
      label: `Tell ${row.customer} their ${row.dish} is cancelled`,
      payload: { to: row.customer, text: `Sorry, no ${row.dish} tonight.` },
      run: internal.shop.sendText,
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
