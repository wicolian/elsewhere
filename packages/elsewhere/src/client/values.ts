import type { GenericSchema, SchemaDefinition } from "convex/server";
import { compareValues, type Value } from "convex/values";
import { ElsewhereError } from "../errors.js";

/** A stored row. A missing field reads as undefined, just like in an index. */
export type Row = { _id: string; _creationTime: number } & { [field: string]: Value | undefined };
export type Fields = { [field: string]: Value | undefined };
export type AnySchema = SchemaDefinition<GenericSchema, boolean>;

export const same = (a: Value | undefined, b: Value | undefined) => compareValues(a, b) === 0;

/** The row without the two fields Convex owns. */
export const fieldsOf = ({ _id, _creationTime, ...fields }: Row): Fields => fields;

/** Read "a" or "a.b.c". */
export function fieldAt(row: Fields, path: string): Value | undefined {
  let at: unknown = row;
  for (const step of path.split(".")) at = isObject(at) ? at[step] : undefined;
  return at as Value | undefined;
}

/** A deep copy with every id in `ids` swapped for its new one, in values and in the keys of records. */
export function rewrite<T>(value: T, ids: ReadonlyMap<string, string>): T {
  const walk = (at: unknown): unknown =>
    typeof at === "string"
      ? (ids.get(at) ?? at)
      : Array.isArray(at)
        ? at.map(walk)
        : isObject(at)
          ? Object.fromEntries(Object.entries(at).map(([key, inner]) => [ids.get(key) ?? key, walk(inner)]))
          : at;
  return walk(value) as T;
}

const NO_IDS: ReadonlyMap<string, string> = new Map();
export const copy = <T>(value: T): T => rewrite(value, NO_IDS);

const isObject = (value: unknown): value is Record<string, unknown> =>
  Object.prototype.toString.call(value) === "[object Object]";

/** The fields an index sorts by. Convex adds the creation time, and then the id, to every one of them. */
export function indexFields(schema: AnySchema, table: string, index: string): string[] {
  if (index === "by_id") return ["_id"];
  if (index === "by_creation_time") return ["_creationTime"];
  const found = schema.tables[table]?.[" indexes"]().find((one) => one.indexDescriptor === index);
  if (!found)
    throw new ElsewhereError("UNKNOWN_TABLE", `The schema has no index "${index}" on the table "${table}".`);
  return [...found.fields, "_creationTime"];
}
