import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel.js";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server.js";
import { place } from "./schema.js";
import { openWorld, remember } from "./scope.js";

/** Is any world open that was opened from reality? If not, real writes have nothing to remember. */
export const watched = query({
  args: {},
  returns: v.boolean(),
  handler: async (ctx) => ((await ctx.db.query("reality").first())?.open ?? 0) > 0,
});

/** Real rows are different now. Keep what they were, under every place they were in before or are in now. */
export const rememberReal = mutation({
  args: {
    rows: v.array(
      v.object({ table: v.string(), id: v.string(), before: v.any(), places: v.array(v.object(place)) }),
    ),
  },
  returns: v.null(),
  handler: async (ctx, { rows }) => {
    const reality = await ctx.db.query("reality").first();
    if (reality && reality.open > 0) await remember(ctx, "reality", reality.epoch, rows);
    return null;
  },
});

const row = v.object({ table: v.string(), id: v.string(), doc: v.any(), base: v.any() });

const ownRow = (ctx: QueryCtx, world: Id<"worlds">, id: string) =>
  ctx.db
    .query("overlay")
    .withIndex("by_doc", (q) => q.eq("world", world).eq("docId", id))
    .unique();

/** Write rows in a world. The first write to a row also fixes its `base`: what it was when the world opened. */
export const write = mutation({
  args: { world: v.id("worlds"), rows: v.array(row) },
  returns: v.null(),
  handler: async (ctx, { world: id, rows }) => {
    const world = await openWorld(ctx, id);
    for (const { table, id, doc, base } of rows) {
      const mine = await ownRow(ctx, world._id, id);
      if (mine) await change(ctx, world, mine, { doc, base: mine.base });
      else if (doc || base) {
        if (world.open > 0) await remember(ctx, world._id, world.epoch, [{ table, id }]);
        await ctx.db.insert("overlay", { world: world._id, table, docId: id, doc, base });
      } // else it was added and removed again within one function
    }
    return null;
  },
});

/** For a refresh: rows this world already changed get a new `base` as well. */
export const rebase = mutation({
  args: { world: v.id("worlds"), rows: v.array(row) },
  returns: v.null(),
  handler: async (ctx, { world: id, rows }) => {
    const world = await openWorld(ctx, id);
    for (const { id, doc, base } of rows)
      await change(ctx, world, (await ownRow(ctx, world._id, id))!, { doc, base });
    return null;
  },
});

/** No row before and no row now means this world has nothing to say about it any more. */
async function change(
  ctx: MutationCtx,
  world: Doc<"worlds">,
  mine: Doc<"overlay">,
  to: { doc: unknown; base: unknown },
) {
  if (world.open > 0) {
    await remember(ctx, world._id, world.epoch, [{ table: mine.table, id: mine.docId, before: mine.doc }]);
  }
  if (to.doc === null && to.base === null) await ctx.db.delete("overlay", mine._id);
  else await ctx.db.patch("overlay", mine._id, to);
}

/**
 * The rows of a table that a world sees differently from reality right now: all of them, or only those that matter to
 * one place or one id. Walks from the world up to reality. The nearest scope that says something about a row wins.
 *
 * What this reads is what can make the caller run again, so it reads no more than it was asked for.
 */
export const changes = query({
  args: {
    world: v.id("worlds"),
    table: v.string(),
    only: v.optional(v.union(v.object({ id: v.string() }), v.object(place))),
  },
  returns: v.array(v.object({ id: v.string(), doc: v.any() })),
  handler: async (ctx, { world, table, only = {} }) => {
    const changedIn = (world: Id<"worlds">) => {
      const overlay = ctx.db.query("overlay");
      return "id" in only
        ? overlay.withIndex("by_doc", (q) => q.eq("world", world).eq("docId", only.id))
        : overlay.withIndex("by_table", (q) => q.eq("world", world).eq("table", table));
    };
    const keptSince = ({ scope, epoch, filedBy }: Doc<"worlds">["forks"][number]) => {
      const history = ctx.db.query("history");
      if ("id" in only) {
        return history.withIndex("by_doc", (q) =>
          q.eq("scope", scope).eq("docId", only.id).gte("epoch", epoch),
        );
      }
      if ("field" in only && filedBy?.includes(`${table}.${only.field}`)) {
        const { field, value } = only;
        return history.withIndex("by_place", (q) =>
          q.eq("scope", scope).eq("table", table).eq("field", field).eq("value", value).gte("epoch", epoch),
        );
      }
      return history.withIndex("by_table", (q) =>
        q.eq("scope", scope).eq("table", table).gte("epoch", epoch),
      );
    };

    const found = new Map<string, unknown>();
    const say = (id: string, doc: unknown) => void (found.has(id) || found.set(id, doc));
    const { forks } = await openWorld(ctx, world);
    for await (const row of changedIn(world)) say(row.docId, row.doc);

    for (const fork of forks) {
      // The first thing kept since the fork is what the row was at the fork.
      const changedSince = new Set<string>();
      for await (const row of keptSince(fork)) {
        if (changedSince.has(row.docId)) continue;
        changedSince.add(row.docId);
        if (row.before !== undefined) say(row.docId, row.before);
      }
      if (fork.scope === "reality") break;
      for await (const row of changedIn(fork.scope))
        if (!changedSince.has(row.docId)) say(row.docId, row.doc);
    }
    return [...found].map(([id, doc]) => ({ id, doc }));
  },
});

/** What a world itself changed, oldest first. */
export const own = query({
  args: { world: v.id("worlds") },
  returns: v.array(v.object({ ...row.fields, madeAt: v.number() })),
  handler: async (ctx, { world }) => {
    await openWorld(ctx, world);
    const rows = await ctx.db
      .query("overlay")
      .withIndex("by_table", (q) => q.eq("world", world))
      .collect();
    rows.sort((a, b) => a._creationTime - b._creationTime);
    return rows.map(({ table, docId, doc, base, _creationTime }) => ({
      table,
      id: docId,
      doc,
      base,
      madeAt: _creationTime,
    }));
  },
});
