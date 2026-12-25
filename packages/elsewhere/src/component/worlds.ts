import { v } from "convex/values";
import { internal } from "./_generated/api.js";
import type { Doc, Id } from "./_generated/dataModel.js";
import { mutation, query, type MutationCtx } from "./_generated/server.js";
import { kind, state } from "./schema.js";
import { openWorld, type Scope } from "./scope.js";

const world = v.object({
  id: v.id("worlds"),
  name: v.string(),
  kind,
  parent: v.union(v.id("worlds"), v.null()),
  state,
  openedAt: v.number(),
  clock: v.number(),
  meta: v.any(),
});

const shown = ({ _id: id, name, kind, parent, state, openedAt, clock, meta }: Doc<"worlds">) => ({
  id, name, kind, parent, state, openedAt, clock, meta,
});

/** Opening a world starts a new epoch in the scope it opens from. No row is copied. */
export const open = mutation({
  args: {
    name: v.string(),
    kind,
    from: v.union(v.id("worlds"), v.null()),
    meta: v.any(),
    clock: v.optional(v.number()),
  },
  returns: v.id("worlds"),
  handler: async (ctx, { name, kind, from, meta, clock }) => {
    const parent = from && (await openWorld(ctx, from));
    const reality = parent ? null : await ctx.db.query("reality").first();
    const forks = parent ?? reality ?? { epoch: 0, open: 0 };
    const next = { epoch: forks.epoch + 1, open: forks.open + 1 };
    if (parent) await ctx.db.patch("worlds", parent._id, next);
    else if (reality) await ctx.db.patch("reality", reality._id, next);
    else await ctx.db.insert("reality", next);

    const id = await ctx.db.insert("worlds", {
      name, kind, meta,
      state: "open",
      parent: from,
      forkSeq: next.epoch,
      openedAt: Date.now(),
      clock: clock ?? parent?.clock ?? Date.now(),
      epoch: 0,
      open: 0,
    });
    // Jobs still pending in the parent are pending here too, so advancing this world runs them.
    if (from) {
      const jobs = ctx.db.query("held").withIndex("by_due", (q) => q.eq("world", from).eq("due", true));
      for (const { _id, _creationTime, ...job } of await jobs.collect()) {
        await ctx.db.insert("held", { ...job, world: id, inherited: true });
      }
    }
    return id;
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
      parent !== undefined
        ? state
          ? worlds.withIndex("by_parent", (q) => q.eq("parent", parent).eq("state", state)).order("desc")
          : worlds.withIndex("by_parent", (q) => q.eq("parent", parent)).order("desc")
        : state
          ? worlds.withIndex("by_state", (q) => q.eq("state", state)).order("desc")
          : worlds.order("desc");
    return (await found.take(limit)).map(shown);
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

/** Close a world and everything opened from it, then clean up in the background. Closing twice is fine. */
export const close = mutation({
  args: { id: v.id("worlds"), state: v.union(v.literal("merged"), v.literal("discarded")) },
  returns: v.null(),
  handler: async (ctx, { id, state }) => {
    const world = await ctx.db.get("worlds", id);
    if (world?.state !== "open") return null;
    await closeAll(ctx, id, state);

    const above: Scope = world.parent ?? "reality";
    const parent = world.parent ? await ctx.db.get("worlds", world.parent) : await ctx.db.query("reality").first();
    await ctx.db.patch(parent!._id, { open: parent!.open - 1 });
    await ctx.scheduler.runAfter(0, internal.sweep.run, { scope: above });
    return null;
  },
});

async function closeAll(ctx: MutationCtx, id: Id<"worlds">, state: "merged" | "discarded") {
  await ctx.db.patch("worlds", id, { state, open: 0 });
  await ctx.scheduler.runAfter(0, internal.sweep.run, { scope: id });
  const children = ctx.db.query("worlds").withIndex("by_parent", (q) => q.eq("parent", id).eq("state", "open"));
  for (const child of await children.collect()) await closeAll(ctx, child._id, "discarded");
}
