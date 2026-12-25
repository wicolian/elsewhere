import { v } from "convex/values";
import { mutation, query, worlds } from "./elsewhere";

// The app decides who may do what with worlds, so these are the app's own functions. A real app checks the user here.

const kind = v.optional(v.union(v.literal("decision"), v.literal("dream")));

export const open = mutation({
  args: {
    name: v.string(),
    kind,
    from: v.optional(v.string()),
    clock: v.optional(v.number()),
    ttl: v.optional(v.number()),
    checkReads: v.optional(v.boolean()),
  },
  handler: (ctx, args) => worlds.open(ctx, args),
});
export const get = query({ args: { id: v.string() }, handler: (ctx, { id }) => worlds.get(ctx, id) });
export const list = query({
  args: {
    parent: v.optional(v.union(v.string(), v.null())),
    state: v.optional(v.union(v.literal("open"), v.literal("merged"), v.literal("discarded"))),
    limit: v.optional(v.number()),
  },
  handler: (ctx, args) => worlds.list(ctx, args),
});
/** An argument of your own called `world` means just that: the function runs in reality and is told about a world. */
export const review = query({
  args: { world: v.string() },
  handler: (ctx, { world }) => worlds.diff(ctx, world),
});
export const preview = query({ args: { id: v.string() }, handler: (ctx, { id }) => worlds.preview(ctx, id) });
export const merge = mutation({
  args: {
    id: v.string(),
    settle: v.optional(
      v.record(v.string(), v.union(v.literal("reality"), v.literal("world"), v.literal("both"))),
    ),
    /** The clashes as they were on the screen. */
    seen: v.optional(v.array(v.object({ key: v.string(), reality: v.any(), world: v.any() }))),
  },
  handler: (ctx, { id, settle, seen }) => worlds.merge(ctx, id, { settle, seen }),
});
export const refresh = mutation({
  args: { id: v.string() },
  handler: (ctx, { id }) => worlds.refresh(ctx, id),
});
export const discard = mutation({
  args: { id: v.string() },
  handler: (ctx, { id }) => worlds.discard(ctx, id),
});
export const setClock = mutation({
  args: { id: v.string(), to: v.number() },
  handler: (ctx, { id, to }) => worlds.setClock(ctx, id, to),
});
export const advance = mutation({
  args: { id: v.string(), to: v.number() },
  handler: (ctx, { id, to }) => worlds.advance(ctx, id, { to }),
});
