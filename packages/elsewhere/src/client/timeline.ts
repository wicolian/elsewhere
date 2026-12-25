import type { GenericDataModel, GenericMutationCtx } from "convex/server";
import type { ComponentApi } from "../component/_generated/component.js";
import type { Value } from "convex/values";
import type { AnySchema, Fields, Row } from "./values.js";

export type RawCtx = Pick<GenericMutationCtx<GenericDataModel>, "db" | "runQuery" | "runMutation">;
/** What the app gave to `createElsewhere`. */
export type Env = { component: ComponentApi; schema: AnySchema; labels: Labels };
/** Sentences for scheduled jobs, by the name of the function they run. */
export type Labels = Record<string, (args: Record<string, Value>) => string>;

/**
 * One line of history: reality, or a world. Writes are noted in memory and reach the component in one call, at the end
 * of the function or just before anything else could look (`flush`). After that nothing is assumed (`forget`).
 */
export interface Timeline {
  get(table: string, id: string): Promise<Row | null>;
  insert(table: string, fields: Fields): Promise<string>;
  patch(table: string, id: string, fields: Fields): Promise<void>;
  replace(table: string, id: string, fields: Fields): Promise<void>;
  remove(table: string, id: string): Promise<void>;
  /** Take in a row from a world that merges here. Returns the id it has from now on. */
  adopt(table: string, row: Row): Promise<string>;
  flush(): Promise<void>;
  forget(): void;
}

/** What differs is sent to the component in parts, so a long list stays inside the limits of one call. */
export function* chunks<T>(rows: T[], size = 500) {
  for (let i = 0; i < rows.length; i += size) yield rows.slice(i, i + size);
}
