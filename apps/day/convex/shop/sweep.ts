// elsewhere-ignore-file: a shop that is swept away has no copies left
import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { internalMutation } from "../_generated/server";
import type { MutationCtx } from "../_generated/server";
import { SHOP_LIFE_MS } from "../limits";
import { sendOff } from "./guest";
import { closeRun, openRun } from "./runs";

const TABLES = [
  "shopCustomers",
  "shopOrders",
  "shopInvoices",
  "shopSubscriptions",
  "shopMails",
  "shopRefunds",
  "shopRuns",
  "shopAgents",
  "shopGuests",
  "shopVisits",
] as const;
const BATCH = 300;

/** Close a shop now. What was in it follows. */
export async function drop(ctx: MutationCtx, shop: Id<"shops">) {
  const run = await openRun(ctx, shop);
  if (run) await closeRun(ctx, run, null);
  await sendOff(ctx, shop);
  if (await ctx.db.get("shops", shop)) await ctx.db.delete("shops", shop);
  await ctx.scheduler.runAfter(0, internal.shop.sweep.wipe, { shop });
}

export const wipe = internalMutation({
  args: { shop: v.id("shops") },
  handler: async (ctx, { shop }) => {
    let left = BATCH;
    for (const table of TABLES) {
      const rows = await ctx.db
        .query(table)
        .withIndex("by_shop", (q) => q.eq("shop", shop))
        .take(left);
      for (const { _id } of rows) await ctx.db.delete(_id);
      left -= rows.length;
      if (left === 0) return void (await ctx.scheduler.runAfter(0, internal.shop.sweep.wipe, { shop }));
    }
  },
});

/** Runs every twenty minutes. */
export const run = internalMutation({
  args: {},
  handler: async (ctx) => {
    const visit = await ctx.db
      .query("shopVisits")
      .withIndex("by_at", (q) => q.lt("at", Date.now() - SHOP_LIFE_MS))
      .first();
    if (!visit) return;
    await ctx.db.delete("shopVisits", visit._id);
    await drop(ctx, visit.shop);
    await ctx.scheduler.runAfter(0, internal.shop.sweep.run, {});
  },
});
