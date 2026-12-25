import { v, type Infer } from "convex/values";
import { internal } from "./_generated/api.js";
import type { Doc, Id } from "./_generated/dataModel.js";
import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server.js";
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
});

const shown = ({ _id: id, name, kind, parent, state, openedAt, asOf, ttl, clock, meta }: Doc<"worlds">) => ({
  id,
  name,
  kind,
  parent,
  state,
  openedAt,
  asOf,
  expiresAt: asOf + ttl,
  clock,
  meta,
});

/** Leave from a scope as it is now. That starts a new epoch there. No row is copied. */
async function leave(
  ctx: MutationCtx,
  parent: Doc<"worlds"> | null,
  opened: 0 | 1,
  filedBy: string[],
): Promise<Infer<typeof forks>> {
  const from = parent ?? (await ctx.db.query("reality").first());
  const counts = { epoch: (from?.epoch ?? 0) + 1, open: (from?.open ?? 0) + opened };
  if (from) await ctx.db.patch(from._id, counts);
  else await ctx.db.insert("reality", counts);
  return parent
    ? [{ scope: parent._id, epoch: counts.epoch }, ...parent.forks]
    : [{ scope: "reality", epoch: counts.epoch, filedBy }];
}

export const open = mutation({
  args: {
    name: v.string(),
    kind,
    from: v.union(v.id("worlds"), v.null()),
    meta: v.any(),
    clock: v.optional(v.number()),
    ttl: v.number(),
    filedBy: v.array(v.string()),
  },
  returns: v.id("worlds"),
  handler: async (ctx, { name, kind, from, meta, clock, ttl, filedBy }) => {
    const parent = from && (await openWorld(ctx, from));
    const now = Date.now();
    const id = await ctx.db.insert("worlds", {
      name,
      kind,
      meta,
      ttl,
      state: "open",
      parent: from,
      forks: await leave(ctx, parent, 1, filedBy),
      openedAt: now,
      asOf: now,
      clock: clock ?? parent?.clock ?? now,
      epoch: 0,
      open: 0,
    });
    if (from) await inheritJobs(ctx, from, id);
    if (ttl < Infinity) await ctx.scheduler.runAfter(ttl, internal.worlds.expire, { id });
    return id;
  },
});

/** Leave again, from the same scope as it is now. The caller has already carried this world's own rows along. */
export const refresh = mutation({
  args: { id: v.id("worlds"), filedBy: v.array(v.string()) },
  returns: v.null(),
  handler: async (ctx, { id, filedBy }) => {
    const world = await openWorld(ctx, id);
    const parent = world.parent && (await openWorld(ctx, world.parent));
    await ctx.db.patch("worlds", id, { forks: await leave(ctx, parent, 0, filedBy), asOf: Date.now() });
    if (parent) await inheritJobs(ctx, parent._id, id);
    await ctx.scheduler.runAfter(0, internal.sweep.run, { scope: parent?._id ?? "reality" });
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
  returns: v.null(),
  handler: async (ctx, { id, state }) => {
    await closeWorld(ctx, id, state);
    return null;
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
  await closeAll(ctx, id, state);
  const parent = world.parent
    ? await ctx.db.get("worlds", world.parent)
    : await ctx.db.query("reality").first();
  await ctx.db.patch(parent!._id, { open: parent!.open - 1 });
  // Every scope above may have kept history for this world alone.
  for (const { scope } of world.forks) await ctx.scheduler.runAfter(0, internal.sweep.run, { scope });
}

async function closeAll(ctx: MutationCtx, id: Id<"worlds">, state: "merged" | "discarded") {
  await ctx.db.patch("worlds", id, { state, open: 0, closedAt: Date.now() });
  await ctx.scheduler.runAfter(0, internal.sweep.run, { scope: id });
  const children = ctx.db
    .query("worlds")
    .withIndex("by_parent_state", (q) => q.eq("parent", id).eq("state", "open"));
  for (const child of await children.collect()) await closeAll(ctx, child._id, "discarded");
}
