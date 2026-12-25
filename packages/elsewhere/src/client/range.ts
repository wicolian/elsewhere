import { compareValues, convexToJson, jsonToConvex, type JSONValue, type Value } from "convex/values";
import type { Place } from "./places.js";
import { fieldAt, type Row } from "./values.js";

export type Order = "asc" | "desc";
export type Bound = { op: "eq" | "gt" | "gte" | "lt" | "lte"; field: string; value?: Value | undefined };
/** Part of an index: the fields it sorts by, what was asked of them, and which way to walk. */
export type Range = { fields: string[]; bounds: Bound[]; order: Order };
/** Where a row sits in an index: the value of each indexed field, then its id. */
export type Position = (Value | undefined)[];

const holds: Record<Bound["op"], (order: number) => boolean> = {
  eq: (order) => order === 0,
  gt: (order) => order > 0,
  gte: (order) => order >= 0,
  lt: (order) => order < 0,
  lte: (order) => order <= 0,
};

export const positionOf = ({ fields }: Range, row: Row): Position => [
  ...fields.map((field) => fieldAt(row, field)),
  row._id,
];

export const isWithin = ({ fields, bounds }: Range, position: Position) =>
  bounds.every(({ op, field, value }) => holds[op](compareValues(position[fields.indexOf(field)], value)));

/** Below zero when `a` comes before `b`. */
export function compare({ order }: Range, a: Position, b: Position) {
  for (let i = 0; i < a.length; i++) {
    const found = compareValues(a[i], b[i]);
    if (found !== 0) return order === "asc" ? found : -found;
  }
  return 0;
}

/** `eq` on the first field of an index of the app stays in one place. Anything else can reach the whole table. */
export const placeOf = ({ bounds: [first] }: Pick<Range, "bounds">): Place | undefined =>
  first?.op === "eq" && !first.field.startsWith("_") ? { field: first.field, value: first.value } : undefined;

/** A position as text, for a cursor. A missing field is an empty list, so it stays different from null. */
export const format = (position: Position) =>
  JSON.stringify(position.map((v) => (v === undefined ? [] : [convexToJson(v)])));
export const parse = (cursor: string): Position =>
  (JSON.parse(cursor) as JSONValue[][]).map(([v]) => (v === undefined ? undefined : jsonToConvex(v)));
