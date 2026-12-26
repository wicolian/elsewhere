/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as big from "../big.js";
import type * as calls from "../calls.js";
import type * as crons from "../crons.js";
import type * as files from "../files.js";
import type * as guests from "../guests.js";
import type * as held from "../held.js";
import type * as reads from "../reads.js";
import type * as rows from "../rows.js";
import type * as scope from "../scope.js";
import type * as sweep from "../sweep.js";
import type * as worlds from "../worlds.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";
import { anyApi, componentsGeneric } from "convex/server";

const fullApi: ApiFromModules<{
  big: typeof big;
  calls: typeof calls;
  crons: typeof crons;
  files: typeof files;
  guests: typeof guests;
  held: typeof held;
  reads: typeof reads;
  rows: typeof rows;
  scope: typeof scope;
  sweep: typeof sweep;
  worlds: typeof worlds;
}> = anyApi as any;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
> = anyApi as any;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
> = anyApi as any;

export const components = componentsGeneric() as unknown as {};
