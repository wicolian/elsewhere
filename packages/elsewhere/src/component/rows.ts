import { v } from "convex/values";
import { mutation, query } from "./_generated/server.js";
import { openWorld, remember, type Scope } from "./scope.js";

/** Is any world open that was opened from reality? If not, real writes have nothing to remember. */
export const watched = query({
  args: {},
  returns: v.boolean(),
  handler: async (ctx) => ((await ctx.db.query("reality").first())?.open ?? 0) > 0,
});

/** Real rows are about to be different. Keep what they were. */
export const rememberReal = mutation({
  args: { rows: v.array(v.object({ table: v.string(), id: v.string(), before: v.any() })) },
  returns: v.null(),
  handler: async (ctx, { rows }) => {
    const reality = await ctx.db.query("reality").first();
    if (reality && reality.open > 0) await remember(ctx, "reality", reality.epoch, rows);
    return null;
  },
});

/** Write rows in a world. The first write to a row also fixes its `base`: what it was when the world opened. */
export const write = mutation({
  args: {
    world: v.id("worlds"),
    rows: v.array(v.object({ table: v.string(), id: v.string(), doc: v.any(), base: v.any() })),
  },
  returns: v.null(),
  handler: async (ctx, { world, rows }) => {
    const { epoch, open } = await openWorld(ctx, world);
    for (const { table, id, doc, base } of rows) {
      const mine = await ctx.db
        .query("overlay")
        .withIndex("by_doc", (q) => q.eq("world", world).eq("docId", id))
        .unique();
      if (!mine && !doc && !base) continue; // added and removed again within one function
      if (open > 0) await remember(ctx, world, epoch, [{ table, id, ...(mine && { before: mine.doc }) }]);
      if (!mine) await ctx.db.insert("overlay", { world, table, docId: id, doc, base });
      else if (doc === null && mine.base === null) await ctx.db.delete("overlay", mine._id);
      else await ctx.db.patch("overlay", mine._id, { doc });
    }
    return null;
  },
});

/**
 * Every row of a table that a world sees differently from reality right now.
 * Walks from the world up to reality. The nearest scope that says something about a row wins.
 */
export const changes = query({
  args: { world: v.id("worlds"), table: v.string() },
  returns: v.array(v.object({ id: v.string(), doc: v.any() })),
  handler: async (ctx, { world, table }) => {
    const seen = new Map<string, unknown>();
    const say = (id: string, doc: unknown) => void (seen.has(id) || seen.set(id, doc));

    let here = await openWorld(ctx, world);
    const own = ctx.db.query("overlay").withIndex("by_table", (q) => q.eq("world", world).eq("table", table));
    for await (const row of own) say(row.docId, row.doc);

    for (;;) {
      const above: Scope = here.parent ?? "reality";
      // The first thing kept since the fork is what the row was at the fork.
      const undone = new Set<string>();
      const since = ctx.db
        .query("history")
        .withIndex("by_table", (q) => q.eq("scope", above).eq("table", table).gte("seq", here.forkSeq));
      for await (const row of since) {
        if (undone.has(row.docId)) continue;
        undone.add(row.docId);
        if (row.before !== undefined) say(row.docId, row.before);
      }
      if (above === "reality") break;
      const theirs = ctx.db.query("overlay").withIndex("by_table", (q) => q.eq("world", above).eq("table", table));
      for await (const row of theirs) if (!undone.has(row.docId)) say(row.docId, row.doc);
      here = (await ctx.db.get("worlds", above))!;
    }
    return [...seen].map(([id, doc]) => ({ id, doc }));
  },
});

/** What a world itself changed, for the diff and the merge. */
export const own = query({
  args: { world: v.id("worlds") },
  returns: v.array(v.object({ table: v.string(), id: v.string(), doc: v.any(), base: v.any() })),
  handler: async (ctx, { world }) => {
    await openWorld(ctx, world);
    const rows = await ctx.db.query("overlay").withIndex("by_table", (q) => q.eq("world", world)).collect();
    return rows.map(({ table, docId, doc, base }) => ({ table, id: docId, doc, base }));
  },
});
