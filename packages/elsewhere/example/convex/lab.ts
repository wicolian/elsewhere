import { v } from "convex/values";
import { api, components } from "./_generated/api";
import { mutation, query } from "./elsewhere";

// Plain reads and writes on the `items` table, driven from outside, so a script can compare every world with a model.

const item = {
  a: v.optional(v.number()),
  b: v.union(v.string(), v.null()),
  deep: v.object({ c: v.number() }),
};

export const write = mutation({
  args: {
    writes: v.array(
      v.union(
        v.object({ op: v.literal("insert"), item: v.object(item) }),
        v.object({ op: v.literal("replace"), id: v.id("items"), item: v.object(item) }),
        v.object({ op: v.literal("patch"), id: v.id("items"), a: v.union(v.number(), v.null()) }),
        v.object({ op: v.literal("delete"), id: v.id("items") }),
      ),
    ),
  },
  handler: async (ctx, { writes }) => {
    const rows = [];
    for (const one of writes) {
      if (one.op === "insert") {
        const id = await ctx.db.insert("items", one.item);
        rows.push(await ctx.db.get(id));
      } else if (one.op === "replace") await ctx.db.replace("items", one.id, one.item);
      else if (one.op === "patch") await ctx.db.patch("items", one.id, { a: one.a ?? undefined });
      else await ctx.db.delete(one.id);
    }
    return rows;
  },
});

const bound = v.object({
  op: v.union(v.literal("eq"), v.literal("gt"), v.literal("gte"), v.literal("lt"), v.literal("lte")),
  field: v.string(),
  /** No value at all stands for a missing field. */
  value: v.optional(v.any()),
});

export const read = query({
  args: {
    index: v.union(v.literal("by_a"), v.literal("by_a_b"), v.literal("by_c"), v.literal("by_creation_time")),
    bounds: v.array(bound),
    order: v.union(v.literal("asc"), v.literal("desc")),
    /** Keep only rows where `deep.c` is below this. */
    below: v.union(v.number(), v.null()),
    get: v.union(
      v.object({ take: v.number() }),
      v.object({
        page: v.number(),
        cursor: v.union(v.string(), v.null()),
        endCursor: v.union(v.string(), v.null()),
      }),
    ),
  },
  handler: async (ctx, { index, bounds, order, below, get }) => {
    let rows = ctx.db
      .query("items")
      .withIndex(index as "by_a", (q) =>
        bounds.reduce((q, { op, field, value }) => (q as any)[op](field, value), q),
      )
      .order(order);
    if (below !== null) rows = rows.filter((q) => q.lt(q.field("deep.c"), below));
    if ("page" in get)
      return await rows.paginate({ numItems: get.page, cursor: get.cursor, endCursor: get.endCursor });
    return { page: await rows.take(get.take), isDone: true, continueCursor: "" };
  },
});

export const byId = query({ args: { id: v.id("items") }, handler: (ctx, { id }) => ctx.db.get(id) });

/** In one function: how many items there are with each of these `a`, and what `a` each of these items has. */
export const look = query({
  args: { a: v.array(v.number()), ids: v.array(v.id("items")) },
  handler: async (ctx, { a, ids }) => {
    const count: number[] = [];
    for (const one of a) {
      count.push(
        (
          await ctx.db
            .query("items")
            .withIndex("by_a", (q) => q.eq("a", one))
            .collect()
        ).length,
      );
    }
    return { count, a: await Promise.all(ids.map(async (id) => (await ctx.db.get(id))?.a)) };
  },
});

/** Things a world cannot do. */
export const refused = mutation({
  args: {
    what: v.union(
      v.literal("file"),
      v.literal("search"),
      v.literal("system table"),
      v.literal("other component"),
    ),
  },
  handler: async (ctx, { what }) => {
    if (what === "file") await ctx.storage.generateUploadUrl();
    if (what === "system table") await ctx.db.system.query("_scheduled_functions").first();
    if (what === "search")
      await ctx.db
        .query("couriers")
        .withSearchIndex("by_name", (q) => q.search("name", "ana"))
        .first();
    if (what === "other component")
      await ctx.runMutation(components.elsewhere.worlds.close, { id: "", state: "discarded" });
  },
});

export const fileUrl = query({
  args: { file: v.id("_storage") },
  handler: (ctx, { file }) => ctx.storage.getUrl(file),
});

/** Two patches to one row at the same time, then a function called on the way, which must see both. */
export const together = mutation({
  args: { courier: v.id("couriers") },
  handler: async (ctx, { courier }): Promise<{ load: number; name: string }[]> => {
    await Promise.all([ctx.db.patch(courier, { load: 7 }), ctx.db.patch(courier, { name: "Both" })]);
    await ctx.runMutation(api.shop.setLoad, { courier, load: 8 });
    const row = await ctx.db.get(courier);
    return await ctx.runQuery(api.shop.zone, { zone: row!.zone });
  },
});

export const misfit = mutation({
  args: { courier: v.id("couriers") },
  handler: async (ctx, { courier }) => {
    await ctx.db.patch(courier, { load: "a lot" as never });
  },
});
