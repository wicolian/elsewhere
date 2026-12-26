import { v } from "convex/values";
import { mutation, query, worlds } from "./elsewhere";

const side = v.union(v.literal("reality"), v.literal("world"));

/** Stays live: a new clash shows up the moment reality moves. */
export const clashes = query({
  args: { id: v.string() },
  handler: (ctx, { id }) => worlds.preview(ctx, id),
});

export const keep = mutation({
  args: { id: v.string(), settle: v.record(v.string(), side) },
  handler: (ctx, { id, settle }) => worlds.merge(ctx, id, { settle }),
});
