// Your own calendar: its events come in as a day, and what you decided goes back out when you say so. We never delete an
// event, never cancel one, and never touch one that other people see.
// elsewhere-ignore-file: your calendar is outside of every plan
import { v } from "convex/values";
import type { Infer } from "convex/values";
import { agree } from "day-rules";
import type { Day } from "day-rules";
import { accountOf, dayOfAccount, enter, newToken, refuse } from "../access";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { action, internalMutation, mutation, query } from "../_generated/server";
import type { ActionCtx, MutationCtx, QueryCtx } from "../_generated/server";
import { getEvent, isOn, listEvents, patchEvent } from "./composio";
import type { Answer, Link } from "./composio";
import { begin, checkMidnight, EMPTY } from "../days";
import { openAsk } from "../desk";
import { stopAsk } from "../agents/copies";
import { bringIn, isEvent, isSame, slotOf, tellByHand, tellSlot, wanted, whoseIs } from "./events";
import type { Event, Slot } from "./events";
import { GONE } from "./follow";
import { interrupt } from "./following";
import * as services from "./services";
import { countCall, letGo, linkOf, serviceOf, signedIn } from "./services";
import { PEOPLE_KEPT } from "../sizes";
import { watched } from "../report";
import { load, rowsOf, save } from "../rows";
import { slot } from "../schema";
import { isZone, LocalDay } from "./zones";

const NOT_CONNECTED = "Your calendar is not connected. Connect it first.";
export const LET_GO = "Google does not let us into your calendar any more. Connect it again.";
const NO_ANSWER = "Your calendar does not answer right now. Try again in a minute.";
/** Somebody who writes has this long. After that somebody else may, and finds out what was done already. */
const WRITE_MS = 5 * 60_000;
/** So many events at a time. */
const HANDS = 4;

// ---- connect ----

/** What can be connected here at all. */
export const on = query({
  args: {},
  returns: v.object({ calendar: v.boolean(), mail: v.boolean() }),
  handler: async () => ({ calendar: isOn("calendar"), mail: isOn("mail") }),
});

const state_ = v.union(v.literal("none"), v.literal("waiting"), v.literal("connected"));
/** What this account has connected. Null when nobody is signed in. */
export const state = query({
  args: {},
  returns: v.union(v.null(), v.object({ calendar: state_, mail: state_ })),
  handler: async (ctx) => {
    const account = await accountOf(ctx);
    if (account === null) return null;
    const service = await serviceOf(ctx, account);
    return {
      calendar: service?.calendar?.state ?? ("none" as const),
      mail: service?.mail?.state ?? ("none" as const),
    };
  },
});

/** The address of Google's page. Afterwards the browser is at `back`, with `arrived` in the address. */
export const connect = action({
  args: { what: services.what, back: v.string() },
  returns: v.object({ url: v.string() }),
  handler: (ctx, { what, back }): Promise<{ url: string }> =>
    watched("calendar.connect", async () => ({ url: await services.connect(ctx, what, back) })),
});
/** Call it once with the `arrived` from the address. Before that, nothing is connected. */
export const arrived = action({
  args: { proof: v.string() },
  returns: services.what,
  handler: (ctx, { proof }): Promise<Infer<typeof services.what>> =>
    watched("calendar.arrived", () => services.arrived(ctx, proof)),
});

export const disconnect = mutation({
  args: { what: services.what },
  returns: v.null(),
  handler: async (ctx, { what }) => {
    const service = await serviceOf(ctx, await signedIn(ctx));
    if (service) await letGo(ctx, service, what);
    return null;
  },
});

// ---- in ----

const whichDay = { day: v.optional(v.id("days")), midnight: v.optional(v.number()) };
type Brought = { day: Id<"days">; added: number; left: string[]; offers: { name: string; email: string }[] };

/** The events of one day become things, in a day you have or in a new one. */
export const bring = action({
  args: { ...whichDay, zone: v.string() },
  returns: v.object({
    day: v.id("days"),
    added: v.number(),
    /** What did not come along, in sentences. */
    left: v.array(v.string()),
    /** People of these events that the account does not keep yet. Written down nowhere, only said here once. */
    offers: v.array(v.object({ name: v.string(), email: v.string() })),
  }),
  handler: (ctx, args): Promise<Brought> =>
    watched("calendar.bring", async () => {
      const ready = await ctx.runMutation(internal.google.calendar.ready, args);
      const answer = await listEvents(ready.link, ready.from, ready.until);
      await stopIfLost(ctx, ready, answer);
      const items =
        answer.is === "answer" && answer.status === 200
          ? ((answer.data as { items?: unknown } | null)?.items ?? [])
          : null;
      if (!Array.isArray(items)) return refuse(NO_ANSWER);
      return await ctx.runMutation(internal.google.calendar.take, {
        ...args,
        midnight: ready.midnight,
        link: ready.link.id,
        events: items.filter(isEvent),
      });
    }),
});

/** Whether this may be asked for at all, and from when until when. */
export const ready = internalMutation({
  args: { ...whichDay, zone: v.string() },
  handler: async (ctx, { day: id, midnight, zone }) => {
    const { account, service, link } = await connected(ctx);
    if (!isZone(zone)) refuse("We do not know that time zone.");
    const row = id && (await enter(ctx, id, {}, "change")).day;
    if (row && row.account !== account) refuse("Your calendar can only come into a day of your own.");
    const local = new LocalDay(row?.midnight ?? midnight ?? refuse("Say which day."), zone);
    checkMidnight(local.midnight, Date.now());
    if (row && Math.abs(row.midnight - local.midnight) > 60 * 60_000)
      refuse("This day was begun in another time zone. Bring your calendar into a new one.");
    await countCall(ctx, account);
    return {
      service: service._id,
      link,
      midnight: local.midnight,
      from: local.at(0),
      until: local.at(24 * 60),
    };
  },
});

export const take = internalMutation({
  args: {
    ...{ day: v.optional(v.id("days")), midnight: v.number(), zone: v.string() },
    ...{ link: v.string(), events: v.array(v.any()) },
  },
  handler: async (ctx, { day: id, midnight, zone, link, events }): Promise<Brought> => {
    const account = await signedIn(ctx),
      local = new LocalDay(midnight, zone);
    const row = id
      ? (await enter(ctx, id, {}, "change")).day
      : ((await sameDay(ctx, account, midnight)) ??
        (await begin(ctx, { visitor: null, account, sample: null, midnight }, EMPTY)));
    // Plans for the day as it was a minute ago are of no use to anybody.
    const ask = await openAsk(ctx, row._id);
    if (ask) await stopAsk(ctx, ask);
    const before = await load(ctx, row);
    const [known, contacts] = await Promise.all([
      eventsOf(ctx, row._id),
      ctx.db
        .query("contacts")
        .withIndex("by_account", (q) => q.eq("account", account))
        .take(PEOPLE_KEPT),
    ]);
    const { day, rows, left, offers } = bringIn(
      before,
      events as Event[],
      local,
      contacts,
      new Set(known.map(({ event }) => event)),
      new Set(known.map(({ thing }) => thing)),
    );
    // On the day the clocks change, a browser counts from the wrong end of the night.
    if (!before.things.length && row.midnight !== midnight) await ctx.db.patch("days", row._id, { midnight });
    await save(ctx, row, before, day);
    for (const one of rows) await ctx.db.insert("events", { ...one, link, day: row._id });
    return { day: row._id, added: rows.length, left, offers };
  },
});

export const eventsOf = (ctx: Pick<QueryCtx, "db">, day: Id<"days">) =>
  ctx.db
    .query("events")
    .withIndex("by_day", (q) => q.eq("day", day))
    .collect();
/** Two midnights this far apart are the same one, on the day the clocks change. */
const AN_HOUR = 60 * 60_000;
/** The day this calendar has filled before. Two of them would both want to write to it. */
export async function sameDay(
  ctx: Pick<QueryCtx, "db">,
  account: string,
  midnight: number,
): Promise<Doc<"days"> | null> {
  const days = await ctx.db
    .query("days")
    .withIndex("by_account", (q) => q.eq("account", account))
    .order("desc")
    .take(50);
  for (const day of days.filter((one) => Math.abs(one.midnight - midnight) <= AN_HOUR))
    if (
      await ctx.db
        .query("events")
        .withIndex("by_day", (q) => q.eq("day", day._id))
        .first()
    )
      return day;
  return null;
}

/** Who is asking, and the calendar they have connected. */
export async function connected(ctx: QueryCtx | MutationCtx) {
  const account = await signedIn(ctx),
    service = await serviceOf(ctx, account);
  const link = linkOf(service, "calendar");
  return service && link ? { account, service, link } : refuse(NOT_CONNECTED);
}

async function stopIfLost(
  ctx: ActionCtx,
  { service, link }: { service: Id<"services">; link: Link },
  answer: Answer,
) {
  if (answer.is !== "lost") return;
  await ctx.runMutation(internal.google.services.lost, { service, what: "calendar", id: link.id });
  refuse(LET_GO);
}

// ---- out ----

const saying = v.array(v.object({ thing: v.string(), says: v.string() }));
type Says = { thing: string; says: string };

/** What the calendar does not know yet. Nothing is written before you say so. Null when the account does not keep this day. */
export const due = query({
  args: { day: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      connected: v.boolean(),
      writing: v.boolean(),
      /** What `write` would do. */
      changes: saying,
      /** Not yet: somebody has to say yes first. */
      waiting: saying,
      /** What you have to do yourself, because other people see it or somebody changed it. */
      byHand: saying,
      /** How many events are not as they were before us. `putBack` is for those. */
      written: v.number(),
    }),
  ),
  handler: async (ctx, { day: id }) => {
    const row = await dayOfAccount(ctx, id);
    if (!row) return null;
    const service = await serviceOf(ctx, row.account!);
    const { changes, waiting, byHand, rows } = await diffWithCalendar(ctx, row);
    return {
      connected: linkOf(service, "calendar") !== null,
      writing: service !== null && service.writing !== null,
      changes: changes.map(({ thing, says }) => ({ thing, says })),
      waiting,
      byHand,
      written: rows.filter(isTouched).length,
    };
  },
});

type Pending = Says & { row: Doc<"events">; want: Slot };
/** We have asked for this event to be made, and never heard whether it was. It is `adding`'s to find out. */
export const isPending = ({ etag }: Doc<"events">) => !etag;
const isTouched = ({ was, now }: Doc<"events">) => !isSame(was, now);

/** The day next to the calendar, as far as we know it. */
async function diffWithCalendar(ctx: Pick<QueryCtx, "db">, row: Doc<"days">) {
  const [day, all, letters] = await Promise.all([
    load(ctx, row),
    eventsOf(ctx, row._id),
    rowsOf(ctx, "letters", row._id),
  ]);
  const rows = all.filter((one) => !isPending(one));
  const changes: Pending[] = [],
    waiting: Says[] = [],
    byHand: Says[] = [];
  /** Things we may look at in the calendar, to see whether their owner has done it by hand. */
  const toCheck: Pending[] = [];
  for (const one of rows.sort((a, b) => a.from - b.from)) {
    const thing = day.things.find(({ key }) => key === one.thing),
      title = thing?.title ?? one.was.title;
    const local = new LocalDay(row.midnight, one.zone),
      want = wanted(one, thing, day.people, local);
    const tell = (all: Says[], says: string) => void all.push({ thing: one.thing, says });
    if (thing?.state === "on" && thing.where !== one.where)
      tell(
        byHand,
        `${title} is ${thing.place === "online" ? "online" : thing.place === "home" ? "at home" : `at ${thing.where}`} now. Change the place in your calendar yourself.`,
      );
    if (isSame(one.now, want)) continue;
    const answer = thing && waitsFor(day, letters, thing);
    if (answer) {
      tell(waiting, answer);
      continue;
    }
    if (one.note?.endsWith(GONE)) tell(byHand, one.note);
    else if (one.whose !== "yours") {
      const says = tellByHand(one, title, thing, day.people, want, local);
      tell(byHand, says);
      toCheck.push({ thing: one.thing, says, row: one, want });
    } else if (one.note) tell(byHand, one.note);
    else
      changes.push({
        thing: one.thing,
        says: tellSlot(title, one.was.title, one.now, want, local),
        row: one,
        want,
      });
  }
  return { changes, waiting, byHand, toCheck, rows };
}

/** Whether a thing hangs on somebody's answer. Only the last message to each of them counts, and only while they are in it. */
export function waitsFor(day: Day, letters: Doc<"letters">[], thing: Day["things"][number]): string | null {
  for (const { key, name } of day.people) {
    if (thing.doer !== key && !thing.with.includes(key)) continue;
    const last = letters
      .filter(
        ({ to, asks, about, state }) =>
          to === key && asks && about.includes(thing.key) && ["sending", "sent", "yes", "no"].includes(state),
      )
      .at(-1);
    if (last?.state === "no")
      return `${name} said no, so ${thing.title} ${agree(thing, "stays")} as it is in your calendar.`;
    if (last && last.state !== "yes") return `${name} has not said yes to ${thing.title} yet.`;
  }
  return null;
}

const written = v.object({ written: v.number(), left: v.array(v.string()) });
type Written = Infer<typeof written>;

/** Put what `due` says into the calendar. Returns what could not be done, in sentences. Pressing it twice does it once. */
export const write = action({
  args: { day: v.id("days") },
  returns: written,
  handler: (ctx, { day }): Promise<Written> => watched("calendar.write", () => goThrough(ctx, day, false)),
});
/** Everything we wrote goes back to what it was before. */
export const putBack = action({
  args: { day: v.id("days") },
  returns: written,
  handler: (ctx, { day }): Promise<Written> => watched("calendar.putBack", () => goThrough(ctx, day, true)),
});

type Job = {
  row: Id<"events">;
  event: string;
  etag: string;
  title: string;
  whose: Doc<"events">["whose"];
  intent: Slot | null;
  want: Slot;
  isOurs: boolean;
};
type Done = "written" | "known" | "lost" | { says: string };

async function goThrough(ctx: ActionCtx, day: Id<"days">, isBack: boolean): Promise<Written> {
  const work = await ctx.runMutation(internal.google.calendar.lock, { day, isBack });
  // Somebody pressed twice. The first one is at it.
  if (!work) return { written: 0, left: [] };
  const queue = [...work.jobs],
    done: Done[] = [];
  try {
    await Promise.all(
      Array.from({ length: HANDS }, async () => {
        for (let job = queue.shift(); job; job = queue.shift()) {
          const result = await settle(ctx, work, job);
          done.push(result);
          if (result === "lost") queue.length = 0;
        }
      }),
    );
  } finally {
    await ctx.runMutation(internal.google.calendar.unlock, { service: work.service, lease: work.lease });
  }
  if (done.includes("lost"))
    await ctx.runMutation(internal.google.services.lost, {
      service: work.service,
      what: "calendar",
      id: work.link.id,
    });
  return {
    written: done.filter((one) => one === "written").length,
    left: [
      ...done.flatMap((one) => (typeof one === "object" ? [one.says] : [])),
      ...(done.includes("lost") ? [LET_GO] : []),
    ],
  };
}

/** One event. Look first, write down what we are about to do, do it, and write down that it is done. */
async function settle(ctx: ActionCtx, { link }: { link: Link }, job: Job): Promise<Done> {
  const { row, event: id, title, want } = job;
  const leave = async (note: string): Promise<Done> => {
    await ctx.runMutation(internal.google.calendar.leave, { row, note });
    return { says: note };
  };
  const written = async (now: Slot, etag: string): Promise<Done> => {
    await ctx.runMutation(internal.google.calendar.wrote, { row, now, etag });
    return "written";
  };
  const changed = `${title} has changed in your calendar since. We left it as it is there.`;
  const gone = `${title} is not in your calendar any more.`;
  const busy: Done = { says: `Your calendar did not answer about ${title}. Press it again.` };

  const seen = await getEvent(link, id);
  if (seen.is === "lost") return "lost";
  if (seen.is !== "answer" || seen.status === 429 || seen.status === 403) return busy;
  const live = seen.status === 200 && isEvent(seen.data) ? seen.data : null;
  if (!live || live.status === "cancelled") return job.isOurs ? leave(gone) : { says: gone };

  const now = slotOf(live);
  let known = job.etag;
  if (live.etag !== known) {
    // The last time we may have written this and never heard back. Then it was us.
    if (job.intent && isSame(now, job.intent)) known = live.etag;
    else if (job.isOurs) return leave(changed);
    else {
      if (isSame(now, want))
        await ctx.runMutation(internal.google.calendar.byOwner, { row, now, etag: live.etag });
      return "known";
    }
  }
  if (!job.isOurs) return "known";
  if (isSame(now, want)) return written(now, known);
  const whose = whoseIs(live);
  if (whose !== "yours") {
    await ctx.runMutation(internal.google.calendar.joined, { row, whose });
    return { says: `Other people are in ${title} now. Change it in your calendar yourself.` };
  }

  // From here on it may have happened, whatever we hear.
  if (!(await ctx.runMutation(internal.google.calendar.intend, { row, now, etag: known, want })))
    return "known";
  const { start, end, title: summary, free } = want;
  const answer = await patchEvent(link, id, known, {
    start,
    end,
    summary,
    transparency: free ? "transparent" : "opaque",
  });
  if (answer.is === "lost") return "lost";
  if (answer.is !== "answer") return busy;
  if (answer.status === 412) return leave(changed);
  if (answer.status === 404 || answer.status === 410) return leave(gone);
  if (answer.status === 400)
    return { says: `Your calendar does not take this change to ${title}. Make it there yourself.` };
  if (answer.status !== 200 || !isEvent(answer.data)) return busy;
  return written(slotOf(answer.data), answer.data.etag);
}

/** Take the calendar for yourself, and make the list. Null when somebody has it. */
export const lock = internalMutation({
  args: { day: v.id("days"), isBack: v.boolean() },
  returns: v.union(
    v.null(),
    v.object({
      service: v.id("services"),
      lease: v.string(),
      link: services.link,
      jobs: v.array(
        v.object({
          row: v.id("events"),
          event: v.string(),
          etag: v.string(),
          title: v.string(),
          whose: v.string(),
          intent: v.union(v.null(), slot),
          want: slot,
          isOurs: v.boolean(),
        }),
      ),
    }),
  ),
  handler: async (
    ctx,
    { day: id, isBack },
  ): Promise<{ service: Id<"services">; lease: string; link: Link; jobs: Job[] } | null> => {
    const { day } = await enter(ctx, id, {}, "change");
    const { account, service, link } = await connected(ctx);
    if (day.account !== account) refuse("There is no calendar behind this day.");
    if (service.writing && service.writing.until > Date.now()) return null;
    await countCall(ctx, account);
    const { changes, toCheck, rows } = await diffWithCalendar(ctx, day);
    const asJob = (row: Doc<"events">, want: Slot, title: string, isOurs: boolean): Job => ({
      row: row._id,
      event: row.event,
      etag: row.etag,
      title,
      whose: row.whose,
      intent: row.want,
      want,
      isOurs,
    });
    const things = new Map((await rowsOf(ctx, "things", day._id)).map(({ key, title }) => [key, title]));
    const titleOf = (row: Doc<"events">) => things.get(row.thing) ?? row.was.title;
    const jobs = isBack
      ? rows.filter((row) => isTouched(row) || row.want).map((row) => asJob(row, row.was, titleOf(row), true))
      : [
          ...changes.map(({ row, want }) => asJob(row, want, titleOf(row), true)),
          ...toCheck.map(({ row, want }) => asJob(row, want, titleOf(row), false)),
        ];
    return { service: service._id, lease: await lease(ctx, service, jobs.length > 0), link, jobs };
  },
});
/** Nobody else writes to this calendar until you give it back. */
export async function lease(ctx: MutationCtx, service: Doc<"services">, isNeeded: boolean): Promise<string> {
  const lease = newToken();
  if (!isNeeded) return lease;
  // Whoever is reading it now would bring back how it was before.
  await interrupt(ctx, service.account);
  await ctx.db.patch("services", service._id, { writing: { lease, until: Date.now() + WRITE_MS } });
  // Whoever writes gives it back. This is for when they never come to that.
  await ctx.scheduler.runAfter(WRITE_MS, internal.google.calendar.unlock, { service: service._id, lease });
  return lease;
}

export const unlock = internalMutation({
  args: { service: v.id("services"), lease: v.string() },
  handler: async (ctx, { service, lease }) => {
    if ((await ctx.db.get("services", service))?.writing?.lease === lease)
      await ctx.db.patch("services", service, { writing: null });
  },
});

/** False when the day has been deleted in the meantime. Then the calendar stays as it is. */
export const intend = internalMutation({
  args: { row: v.id("events"), now: slot, etag: v.string(), want: slot },
  returns: v.boolean(),
  handler: async (ctx, { row, ...known }) => {
    if (!(await ctx.db.get("events", row))) return false;
    await ctx.db.patch("events", row, { ...known, note: null });
    return true;
  },
});
export const wrote = internalMutation({
  args: { row: v.id("events"), now: slot, etag: v.string() },
  handler: async (ctx, { row, ...known }) => {
    if (await ctx.db.get("events", row))
      await ctx.db.patch("events", row, { ...known, want: null, note: null });
  },
});
export const leave = internalMutation({
  args: { row: v.id("events"), note: v.string() },
  handler: async (ctx, { row, note }) => {
    if (await ctx.db.get("events", row)) await ctx.db.patch("events", row, { want: null, note });
  },
});
/** Somebody was invited since. It is not ours to change any more. */
export const joined = internalMutation({
  args: { row: v.id("events"), whose: v.union(v.literal("shared"), v.literal("theirs")) },
  handler: async (ctx, { row, whose }) => {
    if (await ctx.db.get("events", row)) await ctx.db.patch("events", row, { whose });
  },
});
/** The owner did it by hand. That is how it was before us, then, and there is nothing of ours to put back. */
export const byOwner = internalMutation({
  args: { row: v.id("events"), now: slot, etag: v.string() },
  handler: async (ctx, { row, now, etag }) => {
    const one = await ctx.db.get("events", row);
    const thing = one && (await rowsOf(ctx, "things", one.day)).find(({ key }) => key === one.thing);
    if (thing)
      await ctx.db.patch("events", row, { was: now, now, etag, from: thing.start, until: thing.end });
  },
});
