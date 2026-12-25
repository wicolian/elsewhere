import type { GenericDataModel, GenericMutationCtx } from "convex/server";
import type { ComponentApi } from "../component/_generated/component.js";
import { getConvexSize, type Value } from "convex/values";
import type { Outgoing } from "./outside.js";
import type { AnySchema, Fields, Row } from "./values.js";

export type RawCtx = Pick<GenericMutationCtx<GenericDataModel>, "db" | "runQuery" | "runMutation">;
/** What the app gave to `createElsewhere`. */
export type Env = { component: ComponentApi; schema: AnySchema; labels: Labels; allow: Allow };
/** Sentences for scheduled jobs, by the name of the function they run. */
export type Labels = Record<string, (args: Record<string, Value>) => string>;
/** What a world refuses until the app says that it is fine. */
export type Allow = {
  /** List jobs with `ctx.db.system.query`. Those of everybody else are in it as they are now. */
  jobs?: boolean;
  /**
   * Search texts. What is found is right, but a row the world added or changed is ranked by how many of the words it
   * has and how much else, because Convex keeps its own measure to itself.
   */
  search?: boolean;
  /**
   * Which calls to the outside an action may make, like reading ones or those to your own model:
   * `({ url, method }) => method === "GET" || url.host === "api.openai.com"`. No other leaves a world.
   */
  fetch?: (call: Outgoing) => boolean;
};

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
  /** The app has seen this row, so a number it writes there next may be counted on from the old one. */
  saw(id: string): void;
  /** This is what the row is, so there is no need to read it again. */
  knows(id: string, row: Row | null): void;
  flush(): Promise<void>;
  forget(): void;
}

const ROWS_AT_ONCE = 500;
const BYTES_AT_ONCE = 4_000_000;

/** What differs is sent to the component in parts, so a long list stays inside the limits of one call. */
export function* chunks<T extends object>(rows: T[]): Generator<T[]> {
  let [some, bytes]: [T[], number] = [[], 0];
  for (const row of rows) {
    const size = getConvexSize(row as Value);
    if (some.length === ROWS_AT_ONCE || (some.length > 0 && bytes + size > BYTES_AT_ONCE)) {
      yield some;
      [some, bytes] = [[], 0];
    }
    some.push(row);
    bytes += size;
  }
  if (some.length > 0) yield some;
}
