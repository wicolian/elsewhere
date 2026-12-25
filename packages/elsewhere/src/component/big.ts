import { convexToJson, getConvexSize, jsonToConvex, type JSONValue, type Value } from "convex/values";
import type { Id } from "./_generated/dataModel.js";
import type { MutationCtx, QueryCtx } from "./_generated/server.js";

// A row of the app can be as big as Convex allows, 1 MiB. We keep such a row together with a few words about it, or next
// to an older version of itself, and that would be too much for one row of ours. So a big one is kept in pieces.

/** Two rows of this size, and what we note about them, still fit in one. */
const BIG = 400_000;
const PIECE = 900_000;

/** What we keep is null, a list, or a row of the app, and every row has an `_id`. So this is none of them. */
type InPieces = { pieces: Id<"pieces">[] };
const isInPieces = (kept: unknown): kept is InPieces =>
  typeof kept === "object" && kept !== null && !("_id" in kept) && "pieces" in kept;

/** What to store for this row. */
export async function keep(ctx: MutationCtx, row: Value): Promise<Value> {
  if (getConvexSize(row) <= BIG) return row;
  const bytes = new TextEncoder().encode(JSON.stringify(convexToJson(row)));
  const pieces: Id<"pieces">[] = [];
  for (let at = 0; at < bytes.length; at += PIECE) {
    pieces.push(await ctx.db.insert("pieces", { bytes: bytes.slice(at, at + PIECE).buffer }));
  }
  return { pieces } satisfies InPieces;
}

/** The row again, from what was stored. */
export async function whole(ctx: QueryCtx, kept: Value): Promise<Value> {
  if (!isInPieces(kept)) return kept;
  const decoder = new TextDecoder();
  let text = "";
  for (const id of kept.pieces) {
    text += decoder.decode((await ctx.db.get("pieces", id))!.bytes, { stream: true });
  }
  return jsonToConvex(JSON.parse(text) as JSONValue);
}

/** What was stored is not needed any more. */
export async function drop(ctx: MutationCtx, kept: Value | undefined) {
  if (isInPieces(kept)) for (const id of kept.pieces) await ctx.db.delete("pieces", id);
}
