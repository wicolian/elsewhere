import { compareValues, type Infer, type ObjectType } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel.js";
import type { MutationCtx, QueryCtx } from "./_generated/server.js";
import type { place, scope } from "./schema.js";
import { ElsewhereError } from "../errors.js";

export type Scope = Infer<typeof scope>;

export async function openWorld(ctx: QueryCtx, id: Id<"worlds">): Promise<Doc<"worlds">> {
  const world = await ctx.db.get("worlds", id);
  if (!world) throw new ElsewhereError("WORLD_NOT_FOUND", `There is no world ${id}.`);
  if (world.state !== "open") {
    throw new ElsewhereError(
      "WORLD_CLOSED",
      `The world "${world.name}" is ${world.state}, so it cannot be used.`,
    );
  }
  return world;
}

/** Keep what each row was, once per epoch for each of its places, for the worlds that opened before this write. */
export async function remember(
  ctx: MutationCtx,
  scope: Scope,
  epoch: number,
  rows: { table: string; id: string; before?: unknown; places?: ObjectType<typeof place>[] }[],
) {
  for (const { table, id, before, places = [] } of rows) {
    const kept = await ctx.db
      .query("history")
      .withIndex("by_doc", (q) => q.eq("scope", scope).eq("docId", id).eq("epoch", epoch))
      .collect();
    // What it was does not change within an epoch, but it can still come to a new place.
    const row = { scope, table, docId: id, epoch, before: kept.length > 0 ? kept[0]!.before : before };
    const filed: Partial<ObjectType<typeof place>>[] = kept;
    for (const { field, value } of places.length > 0 ? places : [{}]) {
      if (filed.some((one) => one.field === field && compareValues(one.value, value) === 0)) continue;
      await ctx.db.insert("history", { ...row, field, value });
      filed.push({ field, value });
    }
  }
}
