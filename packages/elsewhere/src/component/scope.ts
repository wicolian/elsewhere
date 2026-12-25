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
 * From this many rows at once we no longer look whether a row was kept in this epoch already, and file them all together
 * under no place and no id. Convex lets a mutation ask 4,096 things and write 16,000 rows, and a bulk job of the app
 * needs those for itself. Keeping a row twice is harmless: the first time counts.
 */
const BULK = 200;
/** What the history of many rows at once is filed under: every world that reads the table has to look. */
export const ANY_ROW = "";

type Before = { table: string; id: string; before?: Value; places?: Place[] };

/** Keep what each row was, for the worlds that opened before this write. */
export async function remember(ctx: MutationCtx, scope: Scope, epoch: number, rows: Before[]) {
  const keepRow = async ({ table, id: docId, before }: Before) =>
    await ctx.db.insert("history", {
      ...{ scope, table, docId, epoch },
      ...(before !== undefined && { before: await keep(ctx, before) }),
    });

  if (rows.length >= BULK) {
    for (const row of rows) await keepRow(row);
    for (const table of new Set(rows.map(({ table }) => table)))
      await ctx.db.insert("filed", { scope, table, docId: ANY_ROW, epoch });
    return;
  }
  for (const row of rows) {
    const { table, id: docId, places = [] } = row;
    const filed: Place[] = await ctx.db
      .query("filed")
      .withIndex("by_doc", (q) => q.eq("scope", scope).eq("docId", docId).eq("epoch", epoch))
      .collect();
    if (filed.length === 0) await keepRow(row);
    // What it was does not change within an epoch, but it can still come to a new place.
    for (const { field, value } of places.length === 0 ? [{}] : places) {
      if (filed.some((one) => one.field === field && compareValues(one.value, value) === 0)) continue;
      await ctx.db.insert("filed", { scope, table, docId, epoch, field, value });
      filed.push({ field, value });
    }
  }
}
