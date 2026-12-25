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

/** The same object with another value at this path, or without one there. Everything around it is left as it was. */
export function withAt<T extends Fields>(object: T, [step, ...rest]: string[], value: Value | undefined): T {
  const next: Fields = { ...object };
  next[step!] = rest.length > 0 ? (withAt((object[step!] ?? {}) as Fields, rest, value) as Value) : value;
  if (next[step!] === undefined) delete next[step!];
  return next as T;
}

/** Anything in a text that could be an id. They are longer than any word, and there are no two alike. */
const MAYBE_ID = /[0-9A-Za-z]{20,}/g;

/** A deep copy with every id in `ids` swapped for its new one: in values, in the keys of records and inside a text. */
export function rewrite<T>(value: T, ids: ReadonlyMap<string, string>): T {
  const text = (at: string) =>
    ids.size === 0 ? at : (ids.get(at) ?? at.replace(MAYBE_ID, (part) => ids.get(part) ?? part));
  const walk = (at: unknown): unknown =>
    typeof at === "string"
      ? text(at)
      : Array.isArray(at)
        ? at.map(walk)
        : isObject(at)
          ? Object.fromEntries(Object.entries(at).map(([key, inner]) => [text(key), walk(inner)]))
          : at;
  return walk(value) as T;
}

const NO_IDS: ReadonlyMap<string, string> = new Map();
export const copy = <T>(value: T): T => rewrite(value, NO_IDS);

export const isObject = (value: unknown): value is Record<string, unknown> =>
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

type VectorIndex = { indexDescriptor: string; vectorField: string };

/** The field a vector index is about. Convex has no typed way to ask a table for these. */
export function vectorField(schema: AnySchema, table: string, index: string): string {
  const definition = schema.tables[table] as unknown as
    { export(): { vectorIndexes: VectorIndex[] } } | undefined;
  const found = definition?.export().vectorIndexes.find((one) => one.indexDescriptor === index);
  if (!found)
    throw new ElsewhereError(
      "UNKNOWN_TABLE",
      `The schema has no vector index "${index}" on the table "${table}".`,
    );
  return found.vectorField;
}
