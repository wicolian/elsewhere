import type { Infer } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel.js";
import type { MutationCtx, QueryCtx } from "./_generated/server.js";
import type { scope } from "./schema.js";
import { ElsewhereError } from "../errors.js";

export type Scope = Infer<typeof scope>;

export async function openWorld(ctx: QueryCtx, id: Id<"worlds">): Promise<Doc<"worlds">> {
  const world = await ctx.db.get("worlds", id);
  if (!world) throw new ElsewhereError("WORLD_NOT_FOUND", `There is no world ${id}.`);
  if (world.state !== "open") {
    throw new ElsewhereError("WORLD_CLOSED", `The world "${world.name}" is ${world.state}, so it cannot be used.`);
  }
  return world;
}

/** Keep what each row was, once per row per epoch, for the worlds that opened before this write. */
export async function remember(
  ctx: MutationCtx,
  scope: Scope,
  epoch: number,
  rows: { table: string; id: string; before?: unknown }[],
) {
  for (const { id, ...row } of rows) {
    const kept = await ctx.db
      .query("history")
      .withIndex("by_doc", (q) => q.eq("scope", scope).eq("docId", id).eq("seq", epoch))
      .unique();
    if (!kept) await ctx.db.insert("history", { scope, docId: id, seq: epoch, ...row });
  }
}
