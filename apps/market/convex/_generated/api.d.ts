/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as access from "../access.js";
import type * as agents from "../agents.js";
import type * as ask from "../ask.js";
import type * as cities from "../cities.js";
import type * as city from "../city.js";
import type * as crons from "../crons.js";
import type * as desk from "../desk.js";
import type * as dreams from "../dreams.js";
import type * as elsewhere from "../elsewhere.js";
import type * as levers from "../levers.js";
import type * as limits from "../limits.js";
import type * as messages from "../messages.js";
import type * as model from "../model.js";
import type * as news from "../news.js";
import type * as orders from "../orders.js";
import type * as review from "../review.js";
import type * as roster from "../roster.js";
import type * as search from "../search.js";
import type * as storms from "../storms.js";
import type * as sweep from "../sweep.js";
import type * as tidy from "../tidy.js";
import type * as tools from "../tools.js";
import type * as trace from "../trace.js";
import type * as wish from "../wish.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  access: typeof access;
  agents: typeof agents;
  ask: typeof ask;
  cities: typeof cities;
  city: typeof city;
  crons: typeof crons;
  desk: typeof desk;
  dreams: typeof dreams;
  elsewhere: typeof elsewhere;
  levers: typeof levers;
  limits: typeof limits;
  messages: typeof messages;
  model: typeof model;
  news: typeof news;
  orders: typeof orders;
  review: typeof review;
  roster: typeof roster;
  search: typeof search;
  storms: typeof storms;
  sweep: typeof sweep;
  tidy: typeof tidy;
  tools: typeof tools;
  trace: typeof trace;
  wish: typeof wish;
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
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
};
