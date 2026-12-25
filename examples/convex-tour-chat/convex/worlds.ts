import { v } from "convex/values";
import { mutation, query, worlds } from "./elsewhere";

// The app decides who may use a copy. This demo has no sign-in, so anyone may. A real app checks the user here.

export const open = mutation({
  args: {},
  handler: (ctx) => worlds.open(ctx, { name: "A copy of the chat" }),
});

/** For a screen inside a copy: what it changed, what it is holding and where it clashes. */
export const review = query({
  args: {},
  handler: async (ctx) => {
    const { changes, effects } = await worlds.diff(ctx);
    const { clashes } = await worlds.preview(ctx);
    return { asOf: ctx.world!.asOf, changes, effects, clashes };
  },
});

export const refresh = mutation({
  args: { id: v.string() },
  handler: (ctx, { id }) => worlds.refresh(ctx, id),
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
