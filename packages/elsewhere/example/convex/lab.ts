import { v } from "convex/values";
import { mutation, query } from "./elsewhere";

// Plain reads and writes on the `items` table, driven from outside, so a script can compare every world with a model.

const item = { a: v.optional(v.number()), b: v.union(v.string(), v.null()), deep: v.object({ c: v.number() }) };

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
      v.object({ page: v.number(), cursor: v.union(v.string(), v.null()), endCursor: v.union(v.string(), v.null()) }),
    ),
  },
  handler: async (ctx, { index, bounds, order, below, get }) => {
    let rows = ctx.db
      .query("items")
      .withIndex(index as "by_a", (q) => bounds.reduce((q, { op, field, value }) => (q as any)[op](field, value), q))
      .order(order);
    if (below !== null) rows = rows.filter((q) => q.lt(q.field("deep.c"), below));
    if ("page" in get) return await rows.paginate({ numItems: get.page, cursor: get.cursor, endCursor: get.endCursor });
    return { page: await rows.take(get.take), isDone: true, continueCursor: "" };
  },
});

export const byId = query({ args: { id: v.id("items") }, handler: (ctx, { id }) => ctx.db.get(id) });
