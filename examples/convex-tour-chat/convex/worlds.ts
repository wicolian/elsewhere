import { v } from "convex/values";
import { mutation, query, worlds } from "./elsewhere";

// The app decides who may use a copy. This demo has no sign-in, so anyone may. A real app checks the user here.

export const open = mutation({
  args: {},
  handler: (ctx) => worlds.open(ctx, { name: "A copy of the chat" }),
});

/** What the copy changed, what it is holding and where it clashes, or null once it is merged or thrown away. */
export const review = query({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    const world = await worlds.get(ctx, id);
    if (world?.state !== "open") return null;
    const { changes, effects } = await worlds.diff(ctx, id);
    const { clashes } = await worlds.preview(ctx, id);
    return { openedAt: world.openedAt, changes, effects, clashes };
  },
});

export const merge = mutation({
  args: {
    id: v.string(),
    settle: v.record(
      v.string(),
      v.union(v.literal("reality"), v.literal("world")),
    ),
  },
  handler: (ctx, { id, settle }) => worlds.merge(ctx, id, { settle }),
});

export const discard = mutation({
  args: { id: v.string() },
  handler: (ctx, { id }) => worlds.discard(ctx, id),
});
