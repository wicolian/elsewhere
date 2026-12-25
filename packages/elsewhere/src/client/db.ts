import { ElsewhereError } from "../errors.js";
import type { Place } from "./places.js";
import { WorldQuery } from "./query.js";
import type { ReadLog } from "./reads.js";
import type { AnyCtx } from "./session.js";
import { systemOf } from "./system.js";
import type { Env, Timeline } from "./timeline.js";
import type { Fields } from "./values.js";
import { World } from "./world.js";

/** Dress a timeline up as `ctx.db`. */
export function dbOf(timeline: Timeline, ctx: AnyCtx, env: Env, reads?: ReadLog): object {
  const { schema } = env;
  const raw = ctx.db;
  /** `patch(id, value)` is the older way to write `patch("table", id, value)`. The id knows its table. */
  const withTable =
    <Rest extends unknown[], T>(
      run: (table: string, id: string, ...rest: Rest) => Promise<T>,
      full: number,
    ) =>
    async (...args: unknown[]): Promise<T> => {
      if (args.length >= full && args[full - 1] !== undefined)
        return run(...(args as [string, string, ...Rest]));
      const id = args[0] as string;
      const table = Object.keys(schema.tables).find((name) => raw.normalizeId(name, id));
      if (table) return run(table, ...(args as [string, ...Rest]));
      // Not an id of this app. Convex has the right words for that.
      await raw.get(id as never);
      throw new ElsewhereError("UNKNOWN_TABLE", `The id ${id} is not from a table in the schema.`);
    };

  const writes = {
    insert: (table: string, fields: Fields) => timeline.insert(table, fields),
    patch: withTable((table, id, fields: Fields) => timeline.patch(table, id, fields), 3),
    replace: withTable((table, id, fields: Fields) => timeline.replace(table, id, fields), 3),
    delete: withTable((table, id) => timeline.remove(table, id), 2),
  };
  if (!(timeline instanceof World)) return { ...raw, ...writes };

  return {
    normalizeId: raw.normalizeId,
    ...("vars" in raw && { vars: raw.vars }),
    system: systemOf(ctx, env, timeline.id),
    get: withTable((table, id) => {
      timeline.saw(id);
      reads?.row(table, id);
      return timeline.get(table, id);
    }, 2),
    query: (table: string) => {
      if (!schema.tables[table])
        throw new ElsewhereError("UNKNOWN_TABLE", `The schema has no table "${table}".`);
      const changed = (place?: Place) => timeline.changed(table, place);
      const saw = (id: string) => timeline.saw(id);
      return new WorldQuery({ db: raw, schema, table, changed, saw, search: env.allow.search, reads });
    },
    ...writes,
  };
}
