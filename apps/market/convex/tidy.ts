// What a row by row merge cannot know. The owner and a plan may both have called in riders or opened the same kitchen,
// and an order the plan wanted to cancel may have left the kitchen meanwhile. Runs in the same transaction as the merge.
import type { Clash, ClashKey } from "convex-elsewhere";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";

/** Cancelling an order also takes it from its rider. When the city keeps the order, it has to keep the rider too. */
export async function ridersToRestore(ctx: MutationCtx, clashes: Clash[], settle: Record<ClashKey, "reality" | "world">) {
  const kept = clashes.filter(({ key, table, field }) => table === "orders" && field === "state" && settle[key] === "reality");
  const orders = await Promise.all(kept.map(({ id }) => ctx.db.get("orders", id as Id<"orders">)));
  return orders.filter((order) => order !== null);
}

export async function tidy(ctx: MutationCtx, city: Id<"cities">, before: Doc<"orders">[]) {
  for (const { _id, rider } of before) await ctx.db.patch("orders", _id, { rider });

  const riders = await ctx.db.query("riders").withIndex("by_city", (q) => q.eq("city", city)).collect();
  let next = 1 + Math.max(...riders.map(({ key }) => Number(key.slice(1))));
  // Oldest first, so the riders who are already on the water keep their number.
  for (const { _id } of repeats(riders)) await ctx.db.patch("riders", _id, { key: `r${next++}` });

  const stalls = await ctx.db.query("stalls").withIndex("by_city", (q) => q.eq("city", city)).collect();
  for (const { _id } of repeats(stalls)) await ctx.db.delete("stalls", _id);
}

function repeats<Row extends { key: string }>(rows: Row[]): Row[] {
  const seen = new Set<string>();
  return rows.filter(({ key }) => seen.has(key) || !seen.add(key));
}
