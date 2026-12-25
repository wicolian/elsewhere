import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/** A small delivery shop, with a table for everything a row can hold, and an odd one with many indexes for the checks. */
export default defineSchema({
  couriers: defineTable({ name: v.string(), zone: v.number(), load: v.number() })
    .index("by_zone", ["zone", "load"])
    .searchIndex("by_name", { searchField: "name" }),
  orders: defineTable({
    dish: v.string(),
    courier: v.union(v.id("couriers"), v.null()),
    status: v.union(v.literal("cooking"), v.literal("out"), v.literal("done"), v.literal("cancelled")),
    placedAt: v.number(),
    /** Orders cooked together. Rows can point at rows that came later. */
    together: v.array(v.id("orders")),
    reminder: v.optional(v.id("_scheduled_functions")),
  }).index("by_status", ["status", "placedAt"]),
  /** Every message that really went out. */
  outbox: defineTable({ to: v.string(), text: v.string(), order: v.id("orders") }),
  menus: defineTable({
    zone: v.number(),
    /** What is written on it. It can speak of an order: "Like orders/ID, with rice". */
    text: v.string(),
    hours: v.object({ from: v.number(), to: v.number() }),
    prices: v.record(v.string(), v.number()),
    /** Two shapes, and half of one with half of the other is neither. */
    offer: v.union(
      v.object({ kind: v.literal("less"), percent: v.number() }),
      v.object({ kind: v.literal("gift"), dish: v.string(), above: v.optional(v.number()) }),
      v.null(),
    ),
    taste: v.array(v.float64()),
    photo: v.union(v.id("_storage"), v.null()),
  })
    .index("by_zone", ["zone"])
    .searchIndex("by_text", { searchField: "text", filterFields: ["zone"] })
    .vectorIndex("by_taste", { vectorField: "taste", dimensions: 2, filterFields: ["zone"] }),
  items: defineTable({
    a: v.optional(v.number()),
    b: v.union(v.string(), v.null()),
    deep: v.object({ c: v.number() }),
  })
    .index("by_a", ["a"])
    .index("by_a_b", ["a", "b"])
    .index("by_c", ["deep.c", "a"]),
});
