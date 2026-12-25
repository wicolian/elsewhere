import type { AnyCtx } from "./session.js";
import type { Timeline } from "./timeline.js";
import type { WorldInfo } from "./types.js";
import type { Row } from "./values.js";

/**
 * So many real rows can be read and changed one by one. Each is a question of its own, and Convex lets a function ask
 * 4,096. A stretch of a table is one question, and so is everything we do to the rows in it.
 */
const ONE_BY_ONE = 3500;

type Known = { table: string; id: string };

/** What a row is now where the world came from. Of the tables with very many, we read the stretch these rows are in. */
export async function readerOf(ctx: AnyCtx, world: WorldInfo, target: Timeline, rows: Known[]) {
  const read = ({ table, id }: Known) => target.get(table, id);
  let left = rows.length;
  if (world.parent || left <= ONE_BY_ONE) return read;

  const tables = new Map<string, string[]>();
  for (const { table, id } of rows) {
    if (!tables.has(table)) tables.set(table, []);
    tables.get(table)!.push(id);
  }
  const found = new Map<string, Row>();
  for (const [table, ids] of [...tables].sort(([, a], [, b]) => b.length - a.length)) {
    if (left <= ONE_BY_ONE) break;
    left -= ids.length;
    ids.sort();
    const stretch = ctx.db
      .query(table)
      .withIndex("by_id", (q) => q.gte("_id", ids[0] as never).lte("_id", ids.at(-1) as never));
    for await (const row of stretch as AsyncIterable<Row>) found.set(row._id, row);
  }
  return async (row: Known) => found.get(row.id) ?? (await read(row));
}
