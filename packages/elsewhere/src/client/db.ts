import type { GenericDatabaseReader, GenericDataModel } from "convex/server";
import { ElsewhereError, refuse } from "../errors.js";
import type { Place } from "./places.js";
import { WorldQuery } from "./query.js";
import type { Timeline } from "./timeline.js";
import type { AnySchema, Fields } from "./values.js";
import { World } from "./world.js";

/** Dress a timeline up as `ctx.db`. */
export function dbOf(
  timeline: Timeline,
  raw: GenericDatabaseReader<GenericDataModel>,
  schema: AnySchema,
): object {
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
    system: refuse(
      "System tables describe the real deployment",
      "Keep what you need in a table of your own.",
    ),
    get: withTable((table, id) => {
      timeline.saw(id);
      return timeline.get(table, id);
    }, 2),
    query: (table: string) => {
      if (!schema.tables[table])
        throw new ElsewhereError("UNKNOWN_TABLE", `The schema has no table "${table}".`);
      const changed = (place?: Place) => timeline.changed(table, place);
      return new WorldQuery({ db: raw, schema, table, changed, saw: (id) => timeline.saw(id) });
    },
    ...writes,
  };
}
