import { v } from "convex/values";
import { createElsewhere } from "convex-elsewhere";
import { api, components } from "./_generated/api";
import schema from "./schema";

// The same builders, for functions that may do in a world what it refuses otherwise.

const { query, action } = createElsewhere(components.elsewhere, schema, {
  allow: {
    jobs: true,
    search: true,
    fetch: ({ method, url }) => method === "GET" && url.pathname !== "/secret",
  },
});

export const jobs = query({
  args: {},
  handler: (ctx) => ctx.db.system.query("_scheduled_functions").collect(),
});

/** Menus by the words on them, page by page if asked for. */
export const search = query({
  args: {
    text: v.string(),
    zone: v.optional(v.number()),
    page: v.optional(v.object({ numItems: v.number(), cursor: v.union(v.string(), v.null()) })),
  },
  handler: async (ctx, { text, zone, page }) => {
    const found = ctx.db.query("menus").withSearchIndex("by_text", (q) => {
      const words = q.search("text", text);
      return zone === undefined ? words : words.eq("zone", zone);
    });
    if (page) return await found.paginate(page);
    return { page: await found.collect(), isDone: true, continueCursor: "" };
  },
});

/** Looks around and then acts, as an AI does. */
export const imitate = action({
  args: { text: v.string(), zone: v.number() },
  handler: async (ctx, { text, zone }): Promise<void> => {
    const { page } = await ctx.runQuery(api.allowed.search, { text, zone });
    await ctx.runMutation(api.menus.add, { zone, text: `Like ${page[0]?.text}` });
  },
});

export const call = action({
  args: { url: v.string(), method: v.string() },
  handler: async (_, { url, method }) => await (await fetch(url, { method })).text(),
});
