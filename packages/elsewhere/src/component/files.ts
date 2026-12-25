import { v } from "convex/values";
import type { Id } from "./_generated/dataModel.js";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server.js";
import { openWorld } from "./scope.js";

// A component has files of its own and cannot reach those of the app. So we only say which ones have to go.

const inWorld = (ctx: QueryCtx, world: Id<"worlds"> | null) =>
  ctx.db.query("files").withIndex("by_world", (q) => q.eq("world", world));

export const stored = mutation({
  args: { world: v.id("worlds"), file: v.string() },
  returns: v.null(),
  handler: async (ctx, row) => {
    await openWorld(ctx, row.world);
    await ctx.db.insert("files", row);
    return null;
  },
});

export async function moveFiles(ctx: MutationCtx, from: Id<"worlds">, to: Id<"worlds">) {
  for (const { _id } of await inWorld(ctx, from).collect()) await ctx.db.patch("files", _id, { world: to });
}

/** A world closes. Merged into reality, its files are the app's like any other. */
export async function letGoOfFiles(ctx: MutationCtx, world: Id<"worlds">, state: "merged" | "discarded") {
  for (const { _id } of await inWorld(ctx, world).collect()) {
    if (state === "merged") await ctx.db.delete("files", _id);
    else await ctx.db.patch("files", _id, { world: null });
  }
}

const AT_ONCE = 100;

/** Some of the files that nobody wants any more. */
export const unwanted = query({
  args: {},
  returns: v.array(v.string()),
  handler: async (ctx) => (await inWorld(ctx, null).take(AT_ONCE)).map(({ file }) => file),
});
export const anyUnwanted = async (ctx: QueryCtx) => (await inWorld(ctx, null).first()) !== null;

/** The app has deleted these. */
export const forget = mutation({
  args: { files: v.array(v.string()) },
  returns: v.null(),
  handler: async (ctx, { files }) => {
    for (const file of files) {
      const rows = ctx.db.query("files").withIndex("by_world", (q) => q.eq("world", null).eq("file", file));
      for (const { _id } of await rows.collect()) await ctx.db.delete("files", _id);
    }
    return null;
  },
});
