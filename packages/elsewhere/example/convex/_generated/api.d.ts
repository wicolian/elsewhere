/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as allowed from "../allowed.js";
import type * as bench from "../bench.js";
import type * as door from "../door.js";
import type * as elsewhere from "../elsewhere.js";
import type * as http from "../http.js";
import type * as lab from "../lab.js";
import type * as menus from "../menus.js";
import type * as outside from "../outside.js";
import type * as outsideInNode from "../outsideInNode.js";
import type * as plans from "../plans.js";
import type * as shop from "../shop.js";
import type * as tallies from "../tallies.js";
import type * as worlds from "../worlds.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  allowed: typeof allowed;
  bench: typeof bench;
  door: typeof door;
  elsewhere: typeof elsewhere;
  http: typeof http;
  lab: typeof lab;
  menus: typeof menus;
  outside: typeof outside;
  outsideInNode: typeof outsideInNode;
  plans: typeof plans;
  shop: typeof shop;
  tallies: typeof tallies;
  worlds: typeof worlds;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  elsewhere: import("convex-elsewhere/_generated/component.js").ComponentApi<"elsewhere">;
  tally: import("../tally/_generated/component.js").ComponentApi<"tally">;
};
