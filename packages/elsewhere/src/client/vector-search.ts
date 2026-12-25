import type { Value } from "convex/values";
import type { AnyCtx } from "./session.js";
import type { RowTest } from "./filter.js";
import type { Env } from "./timeline.js";
import { fieldAt, same, vectorField, type Row } from "./values.js";

/** Convex gives no more than this many. */
const MOST = 256;

type Hit = { _id: string; _score: number };
type Asked = { vector: number[]; limit?: number; filter?: (q: typeof filters) => RowTest };

/** What a vector search can filter by, as a test for the world's own rows. */
const filters = {
  eq:
    (field: string, value: Value | undefined): RowTest =>
    (row) =>
      same(fieldAt(row, field), value),
  or:
    (...any: RowTest[]): RowTest =>
    (row) =>
      any.some((test) => test(row)),
};

/**
 * `ctx.vectorSearch` in a world. Convex says how near each real row is, and for the few rows the world sees differently
 * we work out the same number here, so all of them can be put in order.
 */
export const vectorSearchOf =
  (raw: AnyCtx, { component, schema }: Env, world: string) =>
  async (table: string, index: string, asked: Asked): Promise<Hit[]> => {
    const { vector, limit = 10, filter } = asked;
    const field = vectorField(schema, table, index);
    const changed = (await raw.runQuery(component.rows.changes, { world, table })).flat();
    // Some of the nearest may be rows that are different here, so ask for as many more.
    const enough = Math.max(limit, Math.min(limit + changed.length, MOST));
    const real = (await raw.vectorSearch(
      table,
      index as never,
      { ...asked, limit: enough } as never,
    )) as Hit[];

    const here = new Map(changed.map(({ id, doc }) => [id, doc as Row | null]));
    const passes = filter?.(filters) ?? (() => true);
    const ours = [...here.values()].flatMap((row): Hit[] => {
      const theirs = row && passes(row) && fieldAt(row, field);
      return theirs ? [{ _id: row._id, _score: likeness(vector, theirs as number[]) }] : [];
    });
    return [...real.filter(({ _id }) => !here.has(_id)), ...ours]
      .sort((a, b) => b._score - a._score)
      .slice(0, limit);
  };

/** The cosine of the angle between them, as Convex has it: 1 for the same direction, -1 for the opposite one. */
function likeness(a: number[], b: number[]) {
  const dot = (a: number[], b: number[]) => a.reduce((sum, x, i) => sum + x * b[i]!, 0);
  return dot(a, b) / Math.sqrt(dot(a, a) * dot(b, b));
}
