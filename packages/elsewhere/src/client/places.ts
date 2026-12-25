import type { Value } from "convex/values";
import { fieldAt, same, type AnySchema, type Fields, type Row } from "./values.js";

/**
 * All rows of a table with one value in one field, like everything of one day.
 *
 * Apps with many users read through an index that starts with whose rows they want. So what a real row was is filed by
 * the first field of each index of its table, and a world that reads one day never looks at what changed in another.
 */
export type Place = { field: string; value?: Value };

export const isIn = ({ field, value }: Place, row: Row) => same(fieldAt(row, field), value);
export const isSamePlace = (a: Place, b: Place) => a.field === b.field && same(a.value, b.value);

const leadingFields = (schema: AnySchema, table: string) =>
  new Set(schema.tables[table]?.[" indexes"]().map(({ fields }) => fields[0]!));

export const placesOf = (schema: AnySchema, table: string, row: Fields): Place[] =>
  [...leadingFields(schema, table)].map((field) => ({ field, value: fieldAt(row, field) }));

/**
 * Every "table.field" that history is filed by from now on. A world takes this list along when it leaves: with an index
 * the app adds later it still reads the whole table, because nothing older is filed by that one.
 */
export const filedBy = (schema: AnySchema): string[] =>
  Object.keys(schema.tables).flatMap((table) =>
    [...leadingFields(schema, table)].map((field) => `${table}.${field}`),
  );

/** The one place that all rows with these values are in, if history is filed by one of the fields. */
export const placeAmong = (schema: AnySchema, table: string, values: Place[]): Place | undefined =>
  values.find(({ field }) => leadingFields(schema, table).has(field));
