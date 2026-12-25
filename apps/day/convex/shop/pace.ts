// elsewhere-ignore-file: a copy cannot count, so it asks here, and names itself to be let out
import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { internalMutation } from "../_generated/server";
import { atMost } from "../limits";
import type { Writing } from "./door";

/** Every copy has a count of its own, so that three agents at work do not wait for each other. */
export const slow = (ctx: Writing, { _id: shop }: Doc<"shops">) =>
  ctx.runMutation(internal.shop.pace.tick, { shop, world: ctx.world?.id });

export const tick = internalMutation({
  args: { shop: v.id("shops"), world: v.optional(v.string()) },
  handler: (ctx, { shop, world }) =>
    atMost(ctx, "changePerShop", world ?? shop, "That is a lot of changes at once."),
});
