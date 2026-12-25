import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/** A small delivery shop, and one odd table with every kind of index for the checks. */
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
  items: defineTable({
    a: v.optional(v.number()),
    b: v.union(v.string(), v.null()),
    deep: v.object({ c: v.number() }),
  })
    .index("by_a", ["a"])
    .index("by_a_b", ["a", "b"])
    .index("by_c", ["deep.c", "a"]),
});
