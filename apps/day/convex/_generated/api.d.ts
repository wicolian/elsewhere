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
import type * as clashes from "../clashes.js";
import type * as compare from "../compare.js";
import type * as crew from "../crew.js";
import type * as crons from "../crons.js";
import type * as days from "../days.js";
import type * as desk from "../desk.js";
import type * as elsewhere from "../elsewhere.js";
import type * as google_calendar from "../google/calendar.js";
import type * as google_composio from "../google/composio.js";
import type * as google_events from "../google/events.js";
import type * as google_mail from "../google/mail.js";
import type * as google_services from "../google/services.js";
import type * as google_zones from "../google/zones.js";
import type * as http from "../http.js";
import type * as ifNo from "../ifNo.js";
import type * as letters from "../letters.js";
import type * as levers from "../levers.js";
import type * as limits from "../limits.js";
import type * as phone_inbox from "../phone/inbox.js";
import type * as phone_meaning from "../phone/meaning.js";
import type * as phone_news from "../phone/news.js";
import type * as phone_pairing from "../phone/pairing.js";
import type * as phone_phones from "../phone/phones.js";
import type * as phone_photon from "../phone/photon.js";
import type * as phone_wording from "../phone/wording.js";
import type * as recordings from "../recordings.js";
import type * as replies from "../replies.js";
import type * as report from "../report.js";
import type * as rows from "../rows.js";
import type * as same from "../same.js";
import type * as shocks from "../shocks.js";
import type * as sizes from "../sizes.js";
import type * as sweep from "../sweep.js";
import type * as think from "../think.js";
import type * as voice from "../voice.js";
import type * as words_careful from "../words/careful.js";
import type * as words_check from "../words/check.js";
import type * as words_model from "../words/model.js";
import type * as words_read from "../words/read.js";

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
  clashes: typeof clashes;
  compare: typeof compare;
  crew: typeof crew;
  crons: typeof crons;
  days: typeof days;
  desk: typeof desk;
  elsewhere: typeof elsewhere;
  "google/calendar": typeof google_calendar;
  "google/composio": typeof google_composio;
  "google/events": typeof google_events;
  "google/mail": typeof google_mail;
  "google/services": typeof google_services;
  "google/zones": typeof google_zones;
  http: typeof http;
  ifNo: typeof ifNo;
  letters: typeof letters;
  levers: typeof levers;
  limits: typeof limits;
  "phone/inbox": typeof phone_inbox;
  "phone/meaning": typeof phone_meaning;
  "phone/news": typeof phone_news;
  "phone/pairing": typeof phone_pairing;
  "phone/phones": typeof phone_phones;
  "phone/photon": typeof phone_photon;
  "phone/wording": typeof phone_wording;
  recordings: typeof recordings;
  replies: typeof replies;
  report: typeof report;
  rows: typeof rows;
  same: typeof same;
  shocks: typeof shocks;
  sizes: typeof sizes;
  sweep: typeof sweep;
  think: typeof think;
  voice: typeof voice;
  "words/careful": typeof words_careful;
  "words/check": typeof words_check;
  "words/model": typeof words_model;
  "words/read": typeof words_read;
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
