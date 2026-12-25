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
import type * as account from "../account.js";
import type * as ask from "../ask.js";
import type * as brief from "../brief.js";
import type * as calendar from "../calendar.js";
import type * as clashes from "../clashes.js";
import type * as compare from "../compare.js";
import type * as composio from "../composio.js";
import type * as crew from "../crew.js";
import type * as crons from "../crons.js";
import type * as days from "../days.js";
import type * as desk from "../desk.js";
import type * as elsewhere from "../elsewhere.js";
import type * as events from "../events.js";
import type * as hear from "../hear.js";
import type * as http from "../http.js";
import type * as ifNo from "../ifNo.js";
import type * as inbox from "../inbox.js";
import type * as letters from "../letters.js";
import type * as levers from "../levers.js";
import type * as limits from "../limits.js";
import type * as mail from "../mail.js";
import type * as news from "../news.js";
import type * as phones from "../phones.js";
import type * as photon from "../photon.js";
import type * as read from "../read.js";
import type * as reading from "../reading.js";
import type * as recordings from "../recordings.js";
import type * as replies from "../replies.js";
import type * as report from "../report.js";
import type * as rows from "../rows.js";
import type * as same from "../same.js";
import type * as services from "../services.js";
import type * as shocks from "../shocks.js";
import type * as sizes from "../sizes.js";
import type * as sweep from "../sweep.js";
import type * as telling from "../telling.js";
import type * as texting from "../texting.js";
import type * as texts from "../texts.js";
import type * as think from "../think.js";
import type * as voice from "../voice.js";
import type * as zones from "../zones.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  access: typeof access;
  account: typeof account;
  ask: typeof ask;
  brief: typeof brief;
  calendar: typeof calendar;
  clashes: typeof clashes;
  compare: typeof compare;
  composio: typeof composio;
  crew: typeof crew;
  crons: typeof crons;
  days: typeof days;
  desk: typeof desk;
  elsewhere: typeof elsewhere;
  events: typeof events;
  hear: typeof hear;
  http: typeof http;
  ifNo: typeof ifNo;
  inbox: typeof inbox;
  letters: typeof letters;
  levers: typeof levers;
  limits: typeof limits;
  mail: typeof mail;
  news: typeof news;
  phones: typeof phones;
  photon: typeof photon;
  read: typeof read;
  reading: typeof reading;
  recordings: typeof recordings;
  replies: typeof replies;
  report: typeof report;
  rows: typeof rows;
  same: typeof same;
  services: typeof services;
  shocks: typeof shocks;
  sizes: typeof sizes;
  sweep: typeof sweep;
  telling: typeof telling;
  texting: typeof texting;
  texts: typeof texts;
  think: typeof think;
  voice: typeof voice;
  zones: typeof zones;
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
  photon: import("@photon-ai/convex/_generated/component.js").ComponentApi<"photon">;
  staticHosting: import("@convex-dev/static-hosting/_generated/component.js").ComponentApi<"staticHosting">;
};
