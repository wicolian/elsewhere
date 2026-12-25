import { v } from "convex/values";
import { mutation, query } from "./elsewhere";
import schema from "./schema";

const { fields } = schema.tables.menus.validator;

export const add = mutation({
  args: { zone: v.number(), text: v.string(), taste: v.optional(fields.taste) },
  handler: (ctx, { zone, text, taste = [1, 0] }) =>
    ctx.db.insert("menus", {
      zone,
      text,
      taste,
      hours: { from: 9, to: 17 },
      prices: { tea: 2, soup: 5 },
      offer: { kind: "less", percent: 10 },
      photo: null,
    }),
});

export const ofZone = query({
  args: { zone: v.number() },
  handler: (ctx, { zone }) =>
    ctx.db
      .query("menus")
      .withIndex("by_zone", (q) => q.eq("zone", zone))
      .collect(),
});

/** Everything but the menu itself can stay away, and then it stays as it is. */
export const change = mutation({
  args: {
    menu: v.id("menus"),
    text: v.optional(fields.text),
    hours: v.optional(fields.hours),
    prices: v.optional(fields.prices),
    offer: v.optional(fields.offer),
  },
  handler: (ctx, { menu, ...changed }) => ctx.db.patch(menu, changed),
});
