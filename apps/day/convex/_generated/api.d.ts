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
import type * as agents_copies from "../agents/copies.js";
import type * as agents_film from "../agents/film.js";
import type * as agents_friends from "../agents/friends.js";
import type * as agents_hedra from "../agents/hedra.js";
import type * as agents_planner from "../agents/planner.js";
import type * as agents_ready from "../agents/ready.js";
import type * as agents_rehearsal from "../agents/rehearsal.js";
import type * as agents_trace from "../agents/trace.js";
import type * as ask from "../ask.js";
import type * as awake from "../awake.js";
import type * as brief from "../brief.js";
import type * as clashes from "../clashes.js";
import type * as compare from "../compare.js";
import type * as crew from "../crew.js";
import type * as crons from "../crons.js";
import type * as days from "../days.js";
import type * as desk from "../desk.js";
import type * as elsewhere from "../elsewhere.js";
import type * as gateway from "../gateway.js";
import type * as google_adding from "../google/adding.js";
import type * as google_calendar from "../google/calendar.js";
import type * as google_composio from "../google/composio.js";
import type * as google_events from "../google/events.js";
import type * as google_follow from "../google/follow.js";
import type * as google_following from "../google/following.js";
import type * as google_heal from "../google/heal.js";
import type * as google_mail from "../google/mail.js";
import type * as google_pretend from "../google/pretend.js";
import type * as google_services from "../google/services.js";
import type * as google_sync from "../google/sync.js";
import type * as google_zones from "../google/zones.js";
import type * as http from "../http.js";
import type * as ifNo from "../ifNo.js";
import type * as left from "../left.js";
import type * as letters from "../letters.js";
import type * as levers from "../levers.js";
import type * as limits from "../limits.js";
import type * as mend from "../mend.js";
import type * as minute from "../minute.js";
import type * as phone_inbox from "../phone/inbox.js";
import type * as phone_meaning from "../phone/meaning.js";
import type * as phone_news from "../phone/news.js";
import type * as phone_pairing from "../phone/pairing.js";
import type * as phone_phones from "../phone/phones.js";
import type * as phone_photon from "../phone/photon.js";
import type * as phone_wording from "../phone/wording.js";
import type * as purse from "../purse.js";
import type * as rank from "../rank.js";
import type * as recordings from "../recordings.js";
import type * as replies from "../replies.js";
import type * as report from "../report.js";
import type * as rows from "../rows.js";
import type * as same from "../same.js";
import type * as shocks from "../shocks.js";
import type * as shop_asked from "../shop/asked.js";
import type * as shop_brief from "../shop/brief.js";
import type * as shop_counter from "../shop/counter.js";
import type * as shop_crew from "../shop/crew.js";
import type * as shop_door from "../shop/door.js";
import type * as shop_finds from "../shop/finds.js";
import type * as shop_guest from "../shop/guest.js";
import type * as shop_job from "../shop/job.js";
import type * as shop_leave from "../shop/leave.js";
import type * as shop_look from "../shop/look.js";
import type * as shop_pace from "../shop/pace.js";
import type * as shop_post from "../shop/post.js";
import type * as shop_recorded from "../shop/recorded.js";
import type * as shop_runs from "../shop/runs.js";
import type * as shop_stock from "../shop/stock.js";
import type * as shop_sweep from "../shop/sweep.js";
import type * as shop_tables from "../shop/tables.js";
import type * as shop_think from "../shop/think.js";
import type * as shop_tools from "../shop/tools.js";
import type * as shop_visits from "../shop/visits.js";
import type * as shop_words from "../shop/words.js";
import type * as shows from "../shows.js";
import type * as sizes from "../sizes.js";
import type * as sweep from "../sweep.js";
import type * as talk_aloud from "../talk/aloud.js";
import type * as talk_answer from "../talk/answer.js";
import type * as talk_cast from "../talk/cast.js";
import type * as talk_desk from "../talk/desk.js";
import type * as talk_heard from "../talk/heard.js";
import type * as talk_job from "../talk/job.js";
import type * as talk_known from "../talk/known.js";
import type * as talk_own from "../talk/own.js";
import type * as talk_parts from "../talk/parts.js";
import type * as talk_pitch from "../talk/pitch.js";
import type * as talk_plain from "../talk/plain.js";
import type * as talk_rules from "../talk/rules.js";
import type * as talk_several from "../talk/several.js";
import type * as talk_sound from "../talk/sound.js";
import type * as talk_speak from "../talk/speak.js";
import type * as talk_stuck from "../talk/stuck.js";
import type * as talk_whom from "../talk/whom.js";
import type * as talk_why from "../talk/why.js";
import type * as team_asks from "../team/asks.js";
import type * as team_door from "../team/door.js";
import type * as team_levers from "../team/levers.js";
import type * as team_plans from "../team/plans.js";
import type * as team_real from "../team/real.js";
import type * as team_sweep from "../team/sweep.js";
import type * as team_tables from "../team/tables.js";
import type * as team_town from "../team/town.js";
import type * as think from "../think.js";
import type * as trace from "../trace.js";
import type * as voice from "../voice.js";
import type * as weekend_ask from "../weekend/ask.js";
import type * as weekend_chat from "../weekend/chat.js";
import type * as weekend_dad from "../weekend/dad.js";
import type * as weekend_door from "../weekend/door.js";
import type * as weekend_film from "../weekend/film.js";
import type * as weekend_fit from "../weekend/fit.js";
import type * as weekend_ifs from "../weekend/ifs.js";
import type * as weekend_judge from "../weekend/judge.js";
import type * as weekend_lines from "../weekend/lines.js";
import type * as weekend_mouth from "../weekend/mouth.js";
import type * as weekend_open from "../weekend/open.js";
import type * as weekend_polite from "../weekend/polite.js";
import type * as weekend_see from "../weekend/see.js";
import type * as weekend_sense from "../weekend/sense.js";
import type * as weekend_tables from "../weekend/tables.js";
import type * as weekend_things from "../weekend/things.js";
import type * as weekend_voice from "../weekend/voice.js";
import type * as weekend_ways from "../weekend/ways.js";
import type * as words_careful from "../words/careful.js";
import type * as words_check from "../words/check.js";
import type * as words_friend from "../words/friend.js";
import type * as words_late from "../words/late.js";
import type * as words_model from "../words/model.js";
import type * as words_read from "../words/read.js";
import type * as words_sense from "../words/sense.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  access: typeof access;
  account: typeof account;
  "agents/copies": typeof agents_copies;
  "agents/film": typeof agents_film;
  "agents/friends": typeof agents_friends;
  "agents/hedra": typeof agents_hedra;
  "agents/planner": typeof agents_planner;
  "agents/ready": typeof agents_ready;
  "agents/rehearsal": typeof agents_rehearsal;
  "agents/trace": typeof agents_trace;
  ask: typeof ask;
  awake: typeof awake;
  brief: typeof brief;
  clashes: typeof clashes;
  compare: typeof compare;
  crew: typeof crew;
  crons: typeof crons;
  days: typeof days;
  desk: typeof desk;
  elsewhere: typeof elsewhere;
  gateway: typeof gateway;
  "google/adding": typeof google_adding;
  "google/calendar": typeof google_calendar;
  "google/composio": typeof google_composio;
  "google/events": typeof google_events;
  "google/follow": typeof google_follow;
  "google/following": typeof google_following;
  "google/heal": typeof google_heal;
  "google/mail": typeof google_mail;
  "google/pretend": typeof google_pretend;
  "google/services": typeof google_services;
  "google/sync": typeof google_sync;
  "google/zones": typeof google_zones;
  http: typeof http;
  ifNo: typeof ifNo;
  left: typeof left;
  letters: typeof letters;
  levers: typeof levers;
  limits: typeof limits;
  mend: typeof mend;
  minute: typeof minute;
  "phone/inbox": typeof phone_inbox;
  "phone/meaning": typeof phone_meaning;
  "phone/news": typeof phone_news;
  "phone/pairing": typeof phone_pairing;
  "phone/phones": typeof phone_phones;
  "phone/photon": typeof phone_photon;
  "phone/wording": typeof phone_wording;
  purse: typeof purse;
  rank: typeof rank;
  recordings: typeof recordings;
  replies: typeof replies;
  report: typeof report;
  rows: typeof rows;
  same: typeof same;
  shocks: typeof shocks;
  "shop/asked": typeof shop_asked;
  "shop/brief": typeof shop_brief;
  "shop/counter": typeof shop_counter;
  "shop/crew": typeof shop_crew;
  "shop/door": typeof shop_door;
  "shop/finds": typeof shop_finds;
  "shop/guest": typeof shop_guest;
  "shop/job": typeof shop_job;
  "shop/leave": typeof shop_leave;
  "shop/look": typeof shop_look;
  "shop/pace": typeof shop_pace;
  "shop/post": typeof shop_post;
  "shop/recorded": typeof shop_recorded;
  "shop/runs": typeof shop_runs;
  "shop/stock": typeof shop_stock;
  "shop/sweep": typeof shop_sweep;
  "shop/tables": typeof shop_tables;
  "shop/think": typeof shop_think;
  "shop/tools": typeof shop_tools;
  "shop/visits": typeof shop_visits;
  "shop/words": typeof shop_words;
  shows: typeof shows;
  sizes: typeof sizes;
  sweep: typeof sweep;
  "talk/aloud": typeof talk_aloud;
  "talk/answer": typeof talk_answer;
  "talk/cast": typeof talk_cast;
  "talk/desk": typeof talk_desk;
  "talk/heard": typeof talk_heard;
  "talk/job": typeof talk_job;
  "talk/known": typeof talk_known;
  "talk/own": typeof talk_own;
  "talk/parts": typeof talk_parts;
  "talk/pitch": typeof talk_pitch;
  "talk/plain": typeof talk_plain;
  "talk/rules": typeof talk_rules;
  "talk/several": typeof talk_several;
  "talk/sound": typeof talk_sound;
  "talk/speak": typeof talk_speak;
  "talk/stuck": typeof talk_stuck;
  "talk/whom": typeof talk_whom;
  "talk/why": typeof talk_why;
  "team/asks": typeof team_asks;
  "team/door": typeof team_door;
  "team/levers": typeof team_levers;
  "team/plans": typeof team_plans;
  "team/real": typeof team_real;
  "team/sweep": typeof team_sweep;
  "team/tables": typeof team_tables;
  "team/town": typeof team_town;
  think: typeof think;
  trace: typeof trace;
  voice: typeof voice;
  "weekend/ask": typeof weekend_ask;
  "weekend/chat": typeof weekend_chat;
  "weekend/dad": typeof weekend_dad;
  "weekend/door": typeof weekend_door;
  "weekend/film": typeof weekend_film;
  "weekend/fit": typeof weekend_fit;
  "weekend/ifs": typeof weekend_ifs;
  "weekend/judge": typeof weekend_judge;
  "weekend/lines": typeof weekend_lines;
  "weekend/mouth": typeof weekend_mouth;
  "weekend/open": typeof weekend_open;
  "weekend/polite": typeof weekend_polite;
  "weekend/see": typeof weekend_see;
  "weekend/sense": typeof weekend_sense;
  "weekend/tables": typeof weekend_tables;
  "weekend/things": typeof weekend_things;
  "weekend/voice": typeof weekend_voice;
  "weekend/ways": typeof weekend_ways;
  "words/careful": typeof words_careful;
  "words/check": typeof words_check;
  "words/friend": typeof words_friend;
  "words/late": typeof words_late;
  "words/model": typeof words_model;
  "words/read": typeof words_read;
  "words/sense": typeof words_sense;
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
