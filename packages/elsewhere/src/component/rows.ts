import { v, type Value } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel.js";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server.js";
import { drop, keep, whole } from "./big.js";
import { place } from "./schema.js";
import { ANY_ROW, openWorld, remember } from "./scope.js";

/** Is any world open that was opened from reality? If not, real writes have nothing to remember. */
export const watched = query({
  args: {},
  returns: v.boolean(),
  handler: async (ctx) => (await ctx.db.query("reality").first())?.watched ?? false,
});

/** Real rows are different now. Keep what they were, and file it under every place they were in before or are in now. */
export const rememberReal = mutation({
  args: {
    rows: v.array(
      v.object({ table: v.string(), id: v.string(), before: v.any(), places: v.array(v.object(place)) }),
    ),
  },
  returns: v.null(),
  handler: async (ctx, { rows }) => {
    const reality = await ctx.db.query("reality").first();
    if (reality?.watched) await remember(ctx, "reality", reality.epoch, rows);
    return null;
  },
});

const row = v.object({ table: v.string(), id: v.string(), doc: v.any(), base: v.any(), read: v.boolean() });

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
    for (const { table, id, doc, base, read } of rows) {
      const mine = await ownRow(ctx, world._id, id);
      if (mine) await change(ctx, world, mine, { doc, read: mine.read || read });
      else if (doc || base) {
        if (world.watched) await remember(ctx, world._id, world.epoch, [{ table, id }]);
        const kept = { doc: await keep(ctx, doc), base: await keep(ctx, base) };
        await ctx.db.insert("overlay", { world: world._id, table, docId: id, ...kept, read });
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
    for (const { id, doc, base, read } of rows) {
      const mine = (await ownRow(ctx, world._id, id))!;
      await change(ctx, world, mine, { doc, base, read });
    }
    return null;
  },
});

/** No row before and no row now means this world has nothing to say about it any more. */
async function change(
  ctx: MutationCtx,
  world: Doc<"worlds">,
  mine: Doc<"overlay">,
  to: { doc: Value; base?: Value; read: boolean },
) {
  if (world.watched) {
    const before = await whole(ctx, mine.doc);
    await remember(ctx, world._id, world.epoch, [{ table: mine.table, id: mine.docId, before }]);
  }
  await drop(ctx, mine.doc);
  if (to.base !== undefined) await drop(ctx, mine.base);
  const base = to.base === undefined ? mine.base : await keep(ctx, to.base);
  if (to.doc === null && base === null) await ctx.db.delete("overlay", mine._id);
  else await ctx.db.patch("overlay", mine._id, { doc: await keep(ctx, to.doc), base, read: to.read });
}

/** So many rows of one place are looked up one by one. For more, going through what changed in the table is cheaper. */
const ONE_BY_ONE = 500;

/** Convex lets a list have 8,192 things in it. In a list of lists there is room for all that one function can read. */
const IN_ONE_LIST = 1000;
const inLists = <T>(all: T[]): T[][] =>
  Array.from({ length: Math.ceil(all.length / IN_ONE_LIST) }, (_, n) =>
    all.slice(n * IN_ONE_LIST, (n + 1) * IN_ONE_LIST),
  );

/**
 * The rows of a table that a world sees differently from reality right now: all of them, or only those that matter to
 * one place or have one of these ids. Walks from the world up to reality. The nearest scope that says something about a
 * row wins. `asFound` leaves out what the world did itself, so these are the rows as it found them.
 *
 * What this reads is what can make the caller run again, so it reads no more than it was asked for.
 */
export const changes = query({
  args: {
    world: v.id("worlds"),
    table: v.string(),
    only: v.optional(v.union(v.object({ ids: v.array(v.string()) }), v.object(place))),
    asFound: v.optional(v.boolean()),
  },
  returns: v.array(v.array(v.object({ id: v.string(), doc: v.any() }))),
  handler: async (ctx, { world, table, only = {}, asFound = false }) => {
    async function* changedIn(world: Id<"worlds">): AsyncGenerator<Doc<"overlay">> {
      if (!("ids" in only)) {
        yield* ctx.db.query("overlay").withIndex("by_table", (q) => q.eq("world", world).eq("table", table));
      } else {
        for (const id of only.ids) {
          const row = await ownRow(ctx, world, id);
          if (row) yield row;
        }
      }
    }

    const found = new Map<string, Value>();
    const say = (id: string, kept: Value) => void (found.has(id) || found.set(id, kept));
    const { forks } = await openWorld(ctx, world);
    if (!asFound) for await (const row of changedIn(world)) say(row.docId, row.doc);

    for (const fork of forks) {
      const changedSince = new Set<string>();
      for await (const row of keptSince(ctx, fork, table, only)) {
        // The first thing kept since the fork is what the row was at the fork.
        if (changedSince.has(row.docId)) continue;
        changedSince.add(row.docId);
        if (row.before !== undefined) say(row.docId, row.before);
      }
      if (fork.scope === "reality") break;
      for await (const row of changedIn(fork.scope))
        if (!changedSince.has(row.docId)) say(row.docId, row.doc);
    }
    return inLists(
      await Promise.all([...found].map(async ([id, kept]) => ({ id, doc: await whole(ctx, kept) }))),
    );
  },
});

type Only = { ids?: string[]; field?: string; value?: Value };

/** What a scope kept since a world left it, oldest first for each row. */
async function* keptSince(
  ctx: QueryCtx,
  { scope, epoch, filedBy }: Doc<"worlds">["forks"][number],
  table: string,
  { ids: asked, field, value }: Only,
): AsyncGenerator<Doc<"history">> {
  const firstOf = (id: string) =>
    ctx.db
      .query("history")
      .withIndex("by_doc", (q) => q.eq("scope", scope).eq("docId", id).gte("epoch", epoch))
      .first();
  const all = () =>
    ctx.db
      .query("history")
      .withIndex("by_table", (q) => q.eq("scope", scope).eq("table", table).gte("epoch", epoch));

  if (asked) {
    for (const id of asked) {
      const first = await firstOf(id);
      if (first) yield first;
    }
  } else if (field === undefined || !filedBy?.includes(`${table}.${field}`)) yield* all();
  else {
    const ids = new Set<string>();
    for (const at of [{ field, value }, {}] as Only[]) {
      const filed = ctx.db
        .query("filed")
        .withIndex("by_place", (q) =>
          q
            .eq("scope", scope)
            .eq("table", table)
            .eq("field", at.field)
            .eq("value", at.value)
            .gte("epoch", epoch),
        );
      for await (const { docId } of filed) ids.add(docId);
    }
    if (ids.has(ANY_ROW)) yield* all();
    else if (ids.size > ONE_BY_ONE) {
      for await (const row of all()) if (ids.has(row.docId)) yield row;
    } else for (const id of ids) yield (await firstOf(id))!;
  }
}

/** What a world itself changed, oldest first. */
export const own = query({
  args: { world: v.id("worlds") },
  returns: v.array(v.array(v.object({ ...row.fields, madeAt: v.number() }))),
  handler: async (ctx, { world }) => {
    await openWorld(ctx, world);
    const rows = await ctx.db
      .query("overlay")
      .withIndex("by_table", (q) => q.eq("world", world))
      .collect();
    rows.sort((a, b) => a._creationTime - b._creationTime);
    return inLists(
      await Promise.all(
        rows.map(async ({ table, docId, doc, base, read, _creationTime }) => ({
          table,
          id: docId,
          doc: await whole(ctx, doc),
          base: await whole(ctx, base),
          read,
          madeAt: _creationTime,
        })),
      ),
    );
  },
});
