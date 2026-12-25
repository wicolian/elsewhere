import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  couriers: defineTable({
    name: v.string(),
    zone: v.string(),
    /** How many orders they carry. */
    load: v.number(),
  }).index("by_zone", ["zone", "load"]),
  orders: defineTable({
    dish: v.string(),
    customer: v.string(),
    courier: v.union(v.id("couriers"), v.null()),
    status: v.union(v.literal("cooking"), v.literal("out"), v.literal("cancelled")),
    placedAt: v.number(),
  }),
});
