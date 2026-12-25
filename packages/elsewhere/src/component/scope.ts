import { compareValues, type Infer, type ObjectType, type Value } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel.js";
import type { MutationCtx, QueryCtx } from "./_generated/server.js";
import type { place, scope } from "./schema.js";
import { ElsewhereError } from "../errors.js";
import { keep } from "./big.js";

export type Scope = Infer<typeof scope>;
type Place = Partial<ObjectType<typeof place>>;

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

/**
 * From this many rows at once we no longer look whether a row was kept in this epoch already, and file it in no place.
 * Convex lets a mutation ask 4,096 things and write 16,000 rows, and a bulk job of the app needs those for itself.
 * Keeping a row twice is harmless: the first time counts.
 */
const BULK = 200;

/** Keep what each row was, for the worlds that opened before this write. */
export async function remember(
  ctx: MutationCtx,
  scope: Scope,
  epoch: number,
  rows: { table: string; id: string; before?: Value; places?: Place[] }[],
) {
  const inBulk = rows.length >= BULK;
  for (const { table, id: docId, before, places = [] } of rows) {
    const row = { scope, table, docId, epoch };
    const filed: Place[] = inBulk
      ? []
      : await ctx.db
          .query("filed")
          .withIndex("by_doc", (q) => q.eq("scope", scope).eq("docId", docId).eq("epoch", epoch))
          .collect();
    if (filed.length === 0) {
      await ctx.db.insert("history", {
        ...row,
        ...(before !== undefined && { before: await keep(ctx, before) }),
      });
    }
    // What it was does not change within an epoch, but it can still come to a new place.
    for (const { field, value } of inBulk || places.length === 0 ? [{}] : places) {
      if (filed.some((one) => one.field === field && compareValues(one.value, value) === 0)) continue;
      await ctx.db.insert("filed", { ...row, field, value });
      filed.push({ field, value });
    }
  }
}
