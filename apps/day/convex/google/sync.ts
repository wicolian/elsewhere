// Today and tomorrow of a connected calendar, kept as they are over there. It only ever reads: nothing is written to Google
// and nobody is told anything. We ask every few minutes while somebody is here, now and then for a few days after, and then
// not at all, because a calendar we are told about would send us everybody's address and every note in it.
// elsewhere-ignore-file: the plans of a day are closed before the day follows
import { problems } from "day-rules";
import type { Day } from "day-rules";
import { v } from "convex/values";
import { accountOf, newToken, refuse } from "../access";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalAction, internalMutation, mutation, query } from "../_generated/server";
import type { MutationCtx } from "../_generated/server";
import { stopAsk } from "../agents/copies";
import { begin, EMPTY } from "../days";
import { openAsk } from "../desk";
import { limiter } from "../limits";
import { watched } from "../report";
import { load, rowsOf, save } from "../rows";
import { PEOPLE_KEPT } from "../sizes";
import { drop } from "../sweep";
import { eventsOf, sameDay } from "./calendar";
import { changedSince, readEvents } from "./composio";
import { isEvent } from "./events";
import type { Event } from "./events";
import { follow, headline } from "./follow";
import type { Followed } from "./follow";
import { isFollowing, startFollowing, syncOf } from "./following";
import { rehearse } from "./heal";
import { linkOf, serviceOf, signedIn } from "./services";
import * as services from "./services";
import { isZone, LocalDay } from "./zones";

const MINUTE = 60_000,
  HOUR = 60 * MINUTE,
  DAY = 24 * HOUR;
/** Somebody who was here this lately may be looking at the screen. */
const HERE_MS = 10 * MINUTE;
/** We read all of it this often, whatever Google says about changes. */
const WHOLE_MS = HOUR;
/** When somebody opens the page, this old is good enough. */
const FRESH_MS = 2 * MINUTE;
const AT_ONCE = 20,
  PAGES = 4;

/** How long until we look again. Null: not before they are back. */
function pause(seenAt: number, now: number): number | null {
  const away = now - seenAt;
  return away < HERE_MS ? 3 * MINUTE : away < DAY ? 30 * MINUTE : away < 3 * DAY ? 3 * HOUR : null;
}
const nextFor = (seenAt: number, now: number) => {
  const ms = pause(seenAt, now);
  return ms === null ? null : now + ms;
};

// ---- on the screen ----

/** Whether a calendar that gets connected here is followed. It is said before Google asks. */
export const on = query({ args: {}, returns: v.boolean(), handler: async () => isFollowing() });

/** Null when nobody is signed in, nothing is connected, or calendars are not followed here. */
export const state = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      on: v.boolean(),
      syncedAt: v.union(v.null(), v.number()),
      noRoom: v.union(v.null(), v.string()),
      days: v.array(v.id("days")),
    }),
  ),
  handler: async (ctx) => {
    const account = isFollowing() ? await accountOf(ctx) : null;
    if (account === null || !linkOf(await serviceOf(ctx, account), "calendar")) return null;
    const sync = await syncOf(ctx, account);
    return sync?.on
      ? { on: true, syncedAt: sync.syncedAt, noRoom: sync.noRoom, days: sync.days.map(({ day }) => day) }
      : { on: false, syncedAt: null, noRoom: null, days: [] };
  },
});

export const turn = mutation({
  args: { on: v.boolean(), zone: v.string() },
  returns: v.null(),
  handler: async (ctx, { on, zone }) => {
    const account = await signedIn(ctx);
    if (!isFollowing()) refuse("Calendars are not followed here.");
    if (!linkOf(await serviceOf(ctx, account), "calendar"))
      refuse("Your calendar is not connected. Connect it first.");
    const sync = await syncOf(ctx, account);
    if (!on) {
      if (sync) await ctx.db.patch("syncs", sync._id, { on: false, nextAt: null, run: null, since: null });
      return null;
    }
    if (!sync?.on) await startFollowing(ctx, account);
    await arrive(ctx, account, zone);
    return null;
  },
});

/** Somebody has a page of theirs open. Says so once in a while, and that is what keeps their calendar followed. */
export const here = mutation({
  args: { zone: v.string() },
  returns: v.null(),
  handler: async (ctx, { zone }) => {
    const account = isFollowing() ? await accountOf(ctx) : null;
    if (account !== null) await arrive(ctx, account, zone);
    return null;
  },
});

async function arrive(ctx: MutationCtx, account: string, zone: string) {
  const sync = await syncOf(ctx, account),
    now = Date.now();
  if (!sync?.on) return;
  if (!isZone(zone)) refuse("We do not know that time zone.");
  const isStale = !sync.syncedAt || sync.syncedAt < now - FRESH_MS || sync.zone !== zone;
  // Two pages at once ask for one look.
  const isNow = isStale && !(sync.run && sync.nextAt && sync.nextAt > now);
  await ctx.db.patch("syncs", sync._id, {
    ...{ zone, seenAt: now },
    ...(isNow || sync.nextAt === null || sync.nextAt > now + 3 * MINUTE ? { nextAt: nextFor(now, now) } : {}),
  });
  if (isNow) await ctx.scheduler.runAfter(0, internal.google.sync.look, { sync: sync._id });
}

// ---- looking ----

/** Runs every few minutes, and finds out whose turn it is. */
export const poll = internalMutation({
  args: {},
  handler: async (ctx) => {
    if (!isFollowing()) return;
    const now = Date.now();
    const due = await ctx.db
      .query("syncs")
      .withIndex("by_next", (q) => q.gte("nextAt", 0).lte("nextAt", now))
      .take(AT_ONCE);
    for (const sync of due) {
      const nextAt = nextFor(sync.seenAt, now);
      await ctx.db.patch("syncs", sync._id, { nextAt });
      if (nextAt === null) await tidy(ctx, sync, now);
      else await ctx.scheduler.runAfter(0, internal.google.sync.look, { sync: sync._id });
    }
  },
});

export const look = internalAction({
  args: { sync: v.id("syncs") },
  handler: (ctx, { sync }): Promise<void> =>
    watched("calendar.sync", async () => {
      const work = await ctx.runMutation(internal.google.sync.start, { sync });
      if (!work) return;
      const { run, link, service, from, until } = work;
      const isLost = async (answer: { is: string }) => {
        if (answer.is === "lost")
          await ctx.runMutation(internal.google.services.lost, { service, what: "calendar", id: link.id });
        return answer.is === "lost";
      };
      if (work.since) {
        const answer = await changedSince(link, work.since);
        if (await isLost(answer)) return;
        const { items, nextPageToken, nextSyncToken } = pageOf(answer) ?? {};
        if (items?.length === 0 && !nextPageToken && nextSyncToken)
          return void (await ctx.runMutation(internal.google.sync.same, { sync, run, since: nextSyncToken }));
        // It does not answer at all. We try again the next time.
        if (answer.is !== "answer" || (answer.status !== 200 && answer.status !== 410)) return;
        // Something is different, and reading it is one more question.
        if (!(await ctx.runMutation(internal.google.sync.more, { sync, run }))) return;
      }
      const events: Event[] = [];
      let page: string | null = null,
        since: string | null = null;
      for (let n = 0; n < PAGES; n++) {
        if (n && !(await ctx.runMutation(internal.google.sync.more, { sync, run }))) return;
        const answer = await readEvents(link, from, until, page);
        if (await isLost(answer)) return;
        const got = pageOf(answer);
        if (!got) return;
        events.push(...got.items.filter(isEvent));
        page = got.nextPageToken;
        since = got.nextSyncToken;
        if (!page) break;
      }
      await ctx.runMutation(internal.google.sync.apply, { sync, run, events, isAll: page === null, since });
    }),
});

type Page = { items: unknown[]; nextPageToken: string | null; nextSyncToken: string | null };
function pageOf(answer: Awaited<ReturnType<typeof readEvents>>): Page | null {
  if (answer.is !== "answer" || answer.status !== 200 || typeof answer.data !== "object") return null;
  const { items = [], nextPageToken, nextSyncToken } = (answer.data ?? {}) as Record<string, unknown>;
  const text = (one: unknown) => (typeof one === "string" && one ? one : null);
  return Array.isArray(items)
    ? { items, nextPageToken: text(nextPageToken), nextSyncToken: text(nextSyncToken) }
    : null;
}

/** One question to Google. There is an end to them, for each account and for all. */
const mayAsk = async (ctx: MutationCtx, account: string) =>
  (await limiter.limit(ctx, "syncPerAccount", { key: account })).ok &&
  (await limiter.limit(ctx, "syncPerDay", {})).ok;

/** Whether this may be looked at now, and what there is to ask. */
export const start = internalMutation({
  args: { sync: v.id("syncs") },
  returns: v.union(
    v.null(),
    v.object({
      ...{ run: v.string(), service: v.id("services"), link: services.link },
      ...{ since: v.union(v.null(), v.string()), from: v.number(), until: v.number() },
    }),
  ),
  handler: async (ctx, { sync: id }) => {
    const sync = await ctx.db.get("syncs", id);
    if (!isFollowing() || !sync?.on || !sync.zone) return null;
    const service = await serviceOf(ctx, sync.account),
      link = linkOf(service, "calendar"),
      now = Date.now();
    // Somebody is writing to it. What we would read now may be half of it.
    if (!service || !link || (service.writing && service.writing.until > now)) return null;
    if (!(await mayAsk(ctx, sync.account))) return null;
    const [today, tomorrow] = twoDays(now, sync.zone),
      run = newToken();
    // Google's word is about changes. What has only come closer has not changed, so a new day is read from the start.
    const isWhole = sync.from !== today.midnight || sync.readAt < now - WHOLE_MS;
    await ctx.db.patch("syncs", id, { run });
    return {
      ...{ run, service: service._id, link, since: isWhole ? null : sync.since },
      ...{ from: today.at(0), until: tomorrow.at(24 * 60) },
    };
  },
});
export const more = internalMutation({
  args: { sync: v.id("syncs"), run: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { sync: id, run }) => {
    const sync = await ctx.db.get("syncs", id);
    return sync?.run === run && (await mayAsk(ctx, sync.account));
  },
});
export const same = internalMutation({
  args: { sync: v.id("syncs"), run: v.string(), since: v.string() },
  handler: async (ctx, { sync: id, run, since }) => {
    const sync = await ctx.db.get("syncs", id);
    if (sync?.run !== run || !sync.zone) return;
    const now = Date.now();
    await ctx.db.patch("syncs", id, { run: null, since, syncedAt: now });
    await rehearse(ctx, sync, twoDays(now, sync.zone), []);
  },
});

/** Today and tomorrow, by the clock on the wall there. */
function twoDays(now: number, zone: string): [LocalDay, LocalDay] {
  const today = new LocalDay(now - 12 * HOUR, zone);
  return [today, new LocalDay(today.at(36 * 60) - 12 * HOUR, zone)];
}

/** What came back, unless somebody turned it off, disconnected or wrote to the calendar in the meantime. */
export const apply = internalMutation({
  args: {
    ...{ sync: v.id("syncs"), run: v.string(), events: v.array(v.any()) },
    ...{ isAll: v.boolean(), since: v.union(v.null(), v.string()) },
  },
  handler: async (ctx, { sync: id, run, events, isAll, since }) => {
    const sync = await ctx.db.get("syncs", id);
    if (!sync?.on || sync.run !== run || !sync.zone) return;
    const link = linkOf(await serviceOf(ctx, sync.account), "calendar");
    if (!link) return;
    const now = Date.now(),
      both = twoDays(now, sync.zone);
    let days = sync.days,
      noRoom: string | null = null;
    const changed: Id<"days">[] = [];
    for (const local of both) {
      const done = await followDay(ctx, { ...sync, days }, local, events as Event[], isAll, link.id);
      days = done.days;
      noRoom ??= done.noRoom;
      if (done.changed) changed.push(done.changed);
    }
    await ctx.db.patch("syncs", id, {
      ...{ run: null, since: isAll ? since : null, syncedAt: now, readAt: now, from: both[0].midnight },
      ...{ noRoom, days },
    });
    await rehearse(ctx, { ...sync, days }, both, changed);
    await tidy(ctx, { ...sync, days }, now);
  },
});

type Known = Doc<"syncs">["days"];
const isSameMidnight = (a: number, b: number) => Math.abs(a - b) <= HOUR;

async function followDay(
  ctx: MutationCtx,
  { account, days }: Pick<Doc<"syncs">, "account" | "days">,
  local: LocalDay,
  events: Event[],
  isAll: boolean,
  link: string,
): Promise<{ days: Known; noRoom: string | null; changed?: Id<"days"> }> {
  const { midnight } = local,
    known = days.find((one) => isSameMidnight(one.midnight, midnight));
  let row = known ? await ctx.db.get("days", known.day) : await sameDay(ctx, account, midnight);
  // They have deleted it, but may have brought it in again themselves.
  if (known && row?.account !== account) row = await sameDay(ctx, account, midnight);
  if (known && !row) return { days, noRoom: null };

  const [before, rows, letters, contacts] = await Promise.all([
    row ? load(ctx, row) : EMPTY,
    row ? eventsOf(ctx, row._id) : [],
    row ? rowsOf(ctx, "letters", row._id) : [],
    ctx.db
      .query("contacts")
      .withIndex("by_account", (q) => q.eq("account", account))
      .take(PEOPLE_KEPT),
  ]);
  const told = new Set(letters.filter(({ state }) => state !== "unneeded").flatMap(({ about }) => about));
  const zone = row ? new LocalDay(row.midnight, local.zone) : local;
  const now = follow(before, rows, zone, { events, isAll, link, contacts, told });
  if (!row && !now.rows.length) return { days, noRoom: now.noRoom };

  row ??= await begin(ctx, { visitor: null, account, sample: null, midnight }, EMPTY);
  const isDifferent = await settle(ctx, row, before, now, known !== undefined);
  for (const { id, now: to } of now.known) await ctx.db.patch("events", id, to);
  for (const id of now.gone) await ctx.db.delete("events", id);
  for (const one of now.rows) await ctx.db.insert("events", { ...one, day: row._id });
  const mine = { midnight, day: row._id, isOurs: known?.day === row._id ? known.isOurs : rows.length === 0 };
  return {
    days: [...days.filter((one) => one !== known), mine],
    noRoom: now.noRoom,
    ...(isDifferent ? { changed: row._id } : {}),
  };
}

/** The day as the calendar has it now. Says whether that is any different. */
export async function settle(
  ctx: MutationCtx,
  row: Doc<"days">,
  before: Day,
  now: Followed,
  isFollowed: boolean,
): Promise<boolean> {
  const isDifferent = (["people", "things", "blocks"] as const).some(
    (part) =>
      now.day[part].length !== before[part].length || now.day[part].some((one, i) => one !== before[part][i]),
  );
  if (!isDifferent) return false;
  // Plans for the day as it was a minute ago are of no use to anybody.
  const ask = await openAsk(ctx, row._id);
  if (ask) await stopAsk(ctx, ask);
  // It only counts as trouble when it is. Of a day that is followed from now on, it is all new.
  const isBroken = now.says.length > 0 && problems(now.day).length > 0,
    wrong = isFollowed
      ? headline(now.says)
      : before.things.length
        ? "Your calendar came in."
        : "Some plans overlap.";
  await save(ctx, row, before, isBroken ? { ...now.day, wrong } : now.day);
  return true;
}

/** A day we made and nobody did anything with is not kept once it is over. */
async function tidy(ctx: MutationCtx, sync: Pick<Doc<"syncs">, "_id" | "days">, now: number) {
  const over = sync.days.filter(({ midnight }) => midnight < now - 2 * DAY);
  if (!over.length) return;
  for (const { day, isOurs } of over) if (isOurs && !(await isTouched(ctx, day))) await drop(ctx, day);
  await ctx.db.patch("syncs", sync._id, { days: sync.days.filter((one) => !over.includes(one)) });
}
async function isTouched(ctx: MutationCtx, id: Id<"days">): Promise<boolean> {
  const day = await ctx.db.get("days", id);
  if (!day) return true;
  const letter = await ctx.db
    .query("letters")
    .withIndex("by_day", (q) => q.eq("day", id))
    .first();
  if (letter || day.share || day.yours?.length || day.wishes?.length) return true;
  // A plan that was kept, a thing that was added, and one that is not where the calendar had it.
  const last = await ctx.db
    .query("asks")
    .withIndex("by_day", (q) => q.eq("day", id))
    .order("desc")
    .first();
  if (last?.state === "kept") return true;
  const rows = new Map((await eventsOf(ctx, id)).map((row) => [row.thing, row]));
  return (await rowsOf(ctx, "things", id)).some(
    (one) => one.state !== "on" || one.start !== rows.get(one.key)?.from,
  );
}
