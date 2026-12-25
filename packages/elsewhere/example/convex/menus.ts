import { v } from "convex/values";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { action, mutation, query } from "./elsewhere";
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
    zone: v.optional(fields.zone),
    taste: v.optional(fields.taste),
    hours: v.optional(fields.hours),
    prices: v.optional(fields.prices),
    offer: v.optional(fields.offer),
  },
  handler: (ctx, { menu, ...changed }) => ctx.db.patch(menu, changed),
});

export const remove = mutation({
  args: { menu: v.id("menus") },
  handler: (ctx, { menu }) => ctx.db.delete(menu),
});

/** A photo that is stored where the menu is changed. */
export const paint = action({
  args: { menu: v.id("menus"), photo: v.string() },
  handler: async (ctx, { menu, photo }): Promise<Id<"_storage">> => {
    const file = await ctx.storage.store(new Blob([photo]));
    await ctx.runMutation(api.menus.hang, { menu, photo: file });
    return file;
  },
});

export const hang = mutation({
  args: { menu: v.id("menus"), photo: fields.photo },
  handler: async (ctx, { menu, photo }) => {
    const old = (await ctx.db.get(menu))?.photo;
    if (old) await ctx.storage.delete(old);
    await ctx.db.patch(menu, { photo });
  },
});

/** Is there such a file here, and does the list of files have it too? */
export const hasPhoto = query({
  args: { file: v.id("_storage") },
  handler: async (ctx, { file }) => ({
    url: (await ctx.storage.getUrl(file)) !== null,
    row: (await ctx.db.system.get("_storage", file)) !== null,
    listed: (await ctx.db.system.query("_storage").collect()).some(({ _id }) => _id === file),
  }),
});

/** The menus that come nearest to a taste. */
export const near = action({
  args: { taste: fields.taste, zones: v.array(v.number()), limit: v.optional(v.number()) },
  handler: (ctx, { taste, zones, limit }) =>
    ctx.vectorSearch("menus", "by_taste", {
      vector: taste,
      limit,
      filter: (q) => q.or(...zones.map((zone) => q.eq("zone", zone))),
    }),
});
