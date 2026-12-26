import { v, type Infer } from "convex/values";
import { internal } from "./_generated/api.js";
import type { Doc, Id } from "./_generated/dataModel.js";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server.js";
import { anyUnwanted, letGoOfFiles } from "./files.js";
import { inheritJobs } from "./held.js";
import { kind, state, type forks } from "./schema.js";
import { openWorld } from "./scope.js";

const world = v.object({
  id: v.id("worlds"),
  name: v.string(),
  kind,
  parent: v.union(v.id("worlds"), v.null()),
  state,
  openedAt: v.number(),
  asOf: v.number(),
  expiresAt: v.number(),
  clock: v.number(),
  meta: v.any(),
  checkReads: v.optional(v.boolean()),
});

const shown = (world: Doc<"worlds">) => {
  const { _id: id, name, kind, parent, state, openedAt, asOf, ttl, clock, meta } = world;
  const shown = { id, name, kind, parent, state, openedAt, asOf, expiresAt: asOf + ttl, clock, meta };
  return world.readsKey ? { ...shown, checkReads: true } : shown;
};

/**
 * Leave from a scope as it is now. No row is copied. A new epoch begins only if something was kept in this one, so
 * worlds that open side by side share an epoch, and the real writes next to them do not have to start over.
 */
async function leave(
  ctx: MutationCtx,
  parent: Doc<"worlds"> | null,
  filedBy: string[],
): Promise<Infer<typeof forks>> {
  const scope = parent?._id ?? "reality";
  const from = parent ?? (await ctx.db.query("reality").first());
  const kept = await ctx.db
    .query("history")
    .withIndex("by_epoch", (q) => q.eq("scope", scope).eq("epoch", from?.epoch ?? 0))
    .first();
  const epoch = (from?.epoch ?? 0) + (kept ? 1 : 0);
  if (!from) await ctx.db.insert("reality", { epoch, watched: true });
  else if (kept || !from.watched) await ctx.db.patch(from._id, { epoch, watched: true });
  return parent ? [{ scope, epoch }, ...parent.forks] : [{ scope, epoch, filedBy }];
}

/** `litter`: there are files to throw away, and only the caller can. */
const litter = v.boolean();

export const open = mutation({
  args: {
    name: v.string(),
    kind,
    from: v.union(v.id("worlds"), v.null()),
    meta: v.any(),
    clock: v.optional(v.number()),
    ttl: v.number(),
    checkReads: v.optional(v.boolean()),
    filedBy: v.array(v.string()),
  },
  returns: v.object({ id: v.id("worlds"), litter }),
  handler: async (ctx, { from, clock, checkReads, filedBy, ...given }) => {
    const parent = from && (await openWorld(ctx, from));
    const now = Date.now();
    const forks = await leave(ctx, parent, filedBy);
    const id = await ctx.db.insert("worlds", {
      ...given,
      state: "open",
      parent: from,
      forks,
      since: sinceOf({ forks }),
      openedAt: now,
      asOf: now,
      clock: clock ?? parent?.clock ?? now,
      ...((checkReads ?? parent?.readsKey) && { readsKey: crypto.randomUUID() }),
      epoch: 0,
      watched: false,
    });
    if (from) await inheritJobs(ctx, from, id);
    if (given.ttl < Infinity) await ctx.scheduler.runAfter(given.ttl, internal.worlds.expire, { id });
    return { id, litter: await anyUnwanted(ctx) };
  },
});

/** Leave again, from the same scope as it is now. The caller has already carried this world's own rows along. */
export const refresh = mutation({
  args: { id: v.id("worlds"), filedBy: v.array(v.string()) },
  returns: v.null(),
  handler: async (ctx, { id, filedBy }) => {
    const world = await openWorld(ctx, id);
    const parent = world.parent && (await openWorld(ctx, world.parent));
    const forks = await leave(ctx, parent, filedBy);
    await ctx.db.patch("worlds", id, { forks, since: sinceOf({ forks }), asOf: Date.now() });
    if (parent) {
      await inheritJobs(ctx, parent._id, id);
      await ctx.scheduler.runAfter(0, internal.sweep.run, { scope: parent._id });
    }
    await sweepReality(ctx, [sinceOf(world)]);
    return null;
  },
});

export const get = query({
  args: { id: v.string() },
  returns: v.union(world, v.null()),
  handler: async (ctx, args) => {
    const id = ctx.db.normalizeId("worlds", args.id);
    const found = id && (await ctx.db.get("worlds", id));
    return found ? shown(found) : null;
  },
});

/** Newest first. `parent: null` asks for the worlds opened from reality. */
export const list = query({
  args: {
    parent: v.optional(v.union(v.id("worlds"), v.null())),
    state: v.optional(state),
    limit: v.optional(v.number()),
  },
  returns: v.array(world),
  handler: async (ctx, { parent, state, limit = 100 }) => {
    const worlds = ctx.db.query("worlds");
    const found =
      parent !== undefined && state
        ? worlds.withIndex("by_parent_state", (q) => q.eq("parent", parent).eq("state", state))
        : parent !== undefined
          ? worlds.withIndex("by_parent", (q) => q.eq("parent", parent))
          : state
            ? worlds.withIndex("by_state", (q) => q.eq("state", state))
            : worlds;
    return (await found.order("desc").take(limit)).map(shown);
  },
});

export const setClock = mutation({
  args: { id: v.id("worlds"), clock: v.number() },
  returns: v.null(),
  handler: async (ctx, { id, clock }) => {
    await openWorld(ctx, id);
    await ctx.db.patch("worlds", id, { clock });
    return null;
  },
});

/** Close a world and everything opened from it. Closing twice is fine. */
export const close = mutation({
  args: { id: v.id("worlds"), state: v.union(v.literal("merged"), v.literal("discarded")) },
  returns: v.object({ litter }),
  handler: async (ctx, { id, state }) => {
    await closeWorld(ctx, id, state);
    return { litter: await anyUnwanted(ctx) };
  },
});

/** Discard a world nobody came back to. A refresh puts this off. */
export const expire = internalMutation({
  args: { id: v.id("worlds") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const world = await ctx.db.get("worlds", id);
    if (world?.state !== "open") return null;
    const { expiresAt } = shown(world);
    if (expiresAt > Date.now()) await ctx.scheduler.runAt(expiresAt, internal.worlds.expire, { id });
    else await closeWorld(ctx, id, "discarded");
    return null;
  },
});

/** Its rows are cleaned up in the background, and so is the history that only it was looking back to. */
async function closeWorld(ctx: MutationCtx, id: Id<"worlds">, state: "merged" | "discarded") {
  const world = await ctx.db.get("worlds", id);
  if (world?.state !== "open") return;
  const closed = await closeAll(ctx, world, state);
  // While others look back to the same epoch, somebody is watching reality too. So that needs no second look.
  const isLast = await sweepReality(ctx, closed.map(sinceOf));
  if ((world.parent || isLast) && !(await openFrom(ctx, world.parent).first())) {
    const last = world.parent ?? (await ctx.db.query("reality").first())!._id;
    await ctx.db.patch(last, { watched: false });
  }
  // Every scope above may have kept history for this world alone.
  for (const { scope } of world.forks)
    if (scope !== "reality") await ctx.scheduler.runAfter(0, internal.sweep.run, { scope });
}

/** Returns every world it closed. */
async function closeAll(
  ctx: MutationCtx,
  world: Doc<"worlds">,
  state: "merged" | "discarded",
): Promise<Doc<"worlds">[]> {
  const { _id: id } = world;
  await ctx.db.patch("worlds", id, { state, watched: false, closedAt: Date.now() });
  await letGoOfFiles(ctx, id, state);
  await ctx.scheduler.runAfter(0, internal.sweep.run, { scope: id });
  const closed = [world];
  for (const child of await openFrom(ctx, id).collect())
    closed.push(...(await closeAll(ctx, child, "discarded")));
  return closed;
}

/** The epoch of reality that a world looks back to. */
const sinceOf = ({ forks }: Pick<Doc<"worlds">, "forks">) => forks.at(-1)!.epoch;

/**
 * Worlds have just left these epochs of reality. Only the last one to leave an epoch can free any history, so eight that
 * opened together and close together ask for one clean-up and not for eight. Says whether one was the last.
 */
async function sweepReality(ctx: MutationCtx, epochs: number[]): Promise<boolean> {
  for (const epoch of new Set(epochs)) {
    const other = await ctx.db
      .query("worlds")
      .withIndex("by_since", (q) => q.eq("state", "open").eq("since", epoch))
      .first();
    if (other) continue;
    await ctx.scheduler.runAfter(0, internal.sweep.run, { scope: "reality" });
    return true;
  }
  return false;
}

const openFrom = (ctx: QueryCtx, parent: Id<"worlds"> | null) =>
  ctx.db.query("worlds").withIndex("by_parent_state", (q) => q.eq("parent", parent).eq("state", "open"));
