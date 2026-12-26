// A day somebody typed goes into their own calendar, as events that did not exist before. Only when they press it, nobody is
// ever invited, and each thing goes in once: the event has its name before Google hears of it, so asking twice makes one.
// elsewhere-ignore-file: your calendar is outside of every plan
import { v } from "convex/values";
import type { Infer } from "convex/values";
import { clock } from "day-rules";
import type { Day, Thing } from "day-rules";
import { placeOf } from "day-rules/titles";
import { dayOfAccount, enter, newToken, refuse } from "../access";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { action, internalMutation, internalQuery, query } from "../_generated/server";
import type { ActionCtx, QueryCtx } from "../_generated/server";
import { watched } from "../report";
import { load, rowsOf } from "../rows";
import { slot } from "../schema";
import { connected, eventsOf, isPending, LET_GO, lease, waitsFor } from "./calendar";
import { getEvent, insertEvent } from "./composio";
import type { Link } from "./composio";
import { isEvent, slotOf } from "./events";
import type { Slot } from "./events";
import * as services from "./services";
import { countCall } from "./services";
import { isZone, LocalDay } from "./zones";

/** What of this day is not in the calendar, and how much of it we have put there. Null when the account does not keep this day. */
export const open = query({
  args: { day: v.string() },
  returns: v.union(v.null(), v.object({ fresh: v.array(v.string()), added: v.number() })),
  handler: async (ctx, { day: id }) => {
    const row = await dayOfAccount(ctx, id);
    if (!row) return null;
    const { fresh, rows } = await notInIt(ctx, row);
    return {
      fresh: fresh.map(({ thing }) => `${thing.title} at ${clock(thing.start)}`),
      added: rows.filter((one) => one.ours && !isPending(one)).length,
    };
  },
});

/** Your own part of the day, without what hangs on somebody's answer. A pending one may be in the calendar, and we never heard. */
async function notInIt(ctx: Pick<QueryCtx, "db">, day: Doc<"days">) {
  const [now, rows, letters] = await Promise.all([
    load(ctx, day),
    eventsOf(ctx, day._id),
    rowsOf(ctx, "letters", day._id),
  ]);
  const fresh = now.things
    .filter((thing) => thing.state === "on" && isYours(now, thing) && !waitsFor(now, letters, thing))
    .map((thing) => ({ thing, row: rows.find((one) => one.thing === thing.key) }))
    .filter(({ row }) => !row || isPending(row))
    .sort((a, b) => a.thing.start - b.thing.start);
  return { now, fresh, rows };
}
const isYours = ({ people }: Day, { doer, with: others }: Thing) =>
  people.some(({ key, role }) => role === "you" && (doer === key || others.includes(key)));

/** A place you named, and not "Restaurant", which is only our word for wherever lunch is. */
function isSaid({ people }: Day, { title, place, where, with: others }: Thing): boolean {
  if (place === "home" || place === "online") return false;
  const child = people.find(({ key, role }) => role === "child" && others.includes(key));
  return where !== placeOf(title, child, undefined).where;
}

const job = v.object({
  row: v.id("events"),
  event: v.string(),
  title: v.string(),
  where: v.union(v.null(), v.string()),
  want: slot,
  /** Nobody has asked Google for it before. */
  isNew: v.boolean(),
});
type Job = Infer<typeof job>;
type Done = "added" | "gone" | "lost" | { says: string };
const result = v.object({ added: v.number(), left: v.array(v.string()) });

/** Put what `open` says into the calendar. Returns what could not be done, in sentences. Pressing it twice does it once. */
export const add = action({
  args: { day: v.id("days"), zone: v.string() },
  returns: result,
  handler: (ctx, args): Promise<Infer<typeof result>> =>
    watched("calendar.add", async () => {
      const work = await ctx.runMutation(internal.google.adding.lock, args);
      // Somebody pressed twice. The first one is at it.
      if (!work) return { added: 0, left: [] };
      const done: Done[] = [];
      try {
        // One after the other. There are few, and Google does not like many new ones at once.
        for (const one of work.jobs) {
          done.push(
            done.includes("lost") ? await letBe(ctx, one, "lost") : await insert(ctx, work.link, one),
          );
        }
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
        added: done.filter((one) => one === "added").length,
        left: [
          ...done.flatMap((one) => (typeof one === "object" ? [one.says] : [])),
          ...(done.includes("lost") ? [LET_GO] : []),
        ],
      };
    }),
});

async function insert(ctx: ActionCtx, link: Link, one: Job): Promise<Done> {
  const { row, event: id, title, where, want } = one;
  const busy: Done = { says: `Your calendar did not answer about ${title}. Press it again.` };
  if (!(await ctx.runQuery(internal.google.adding.isWanted, { row }))) return "gone";
  let answer = await insertEvent(link, {
    id,
    summary: want.title,
    start: want.start,
    end: want.end,
    ...(where && { location: where }),
  });
  // It is in there already: the last time it arrived, and we never heard. The same when we do not hear now.
  if (answer.is === "unknown" || (answer.is === "answer" && answer.status === 409))
    answer = await getEvent(link, id);
  if (answer.is === "answer" && answer.status === 200 && isEvent(answer.data)) {
    const { data } = answer;
    await ctx.runMutation(internal.google.adding.added, { row, now: slotOf(data), etag: data.etag });
    return "added";
  }
  if (answer.is === "unknown") return busy;
  if (answer.is === "lost") return letBe(ctx, one, "lost");
  if (answer.is === "answer" && answer.status === 400)
    return letBe(ctx, one, { says: `Your calendar does not take ${title}. Add it there yourself.` });
  return letBe(ctx, one, busy);
}
/** It is surely not in the calendar. */
async function letBe(ctx: ActionCtx, { row, isNew }: Job, done: Done): Promise<Done> {
  if (isNew) await ctx.runMutation(internal.google.adding.forget, { row });
  return done;
}

/** Take the calendar for yourself, and give every new thing the name of its event. Null when somebody has it. */
export const lock = internalMutation({
  args: { day: v.id("days"), zone: v.string() },
  returns: v.union(
    v.null(),
    v.object({ service: v.id("services"), lease: v.string(), link: services.link, jobs: v.array(job) }),
  ),
  handler: async (ctx, { day: id, zone }) => {
    const { day } = await enter(ctx, id, {}, "change");
    const { account, service, link } = await connected(ctx);
    if (day.account !== account) refuse("Only a day of your own can go into your calendar.");
    if (!isZone(zone)) refuse("We do not know that time zone.");
    const local = new LocalDay(day.midnight, zone);
    if (Math.abs(day.midnight - local.midnight) > 60 * 60_000)
      refuse("This day was begun in another time zone, so we can't tell its hours here.");
    if (service.writing && service.writing.until > Date.now()) return null;
    await countCall(ctx, account);
    const jobs: Job[] = [];
    const { now, fresh } = await notInIt(ctx, day);
    for (const { thing, row } of fresh) {
      const where = isSaid(now, thing) ? thing.where : null;
      const when = (minute: number) => ({
        dateTime: new Date(local.at(minute)).toISOString(),
        timeZone: zone,
      });
      const want: Slot = row?.now ?? {
        start: when(thing.start),
        end: when(thing.end),
        title: thing.title,
        free: false,
      };
      const event = row?.event ?? newToken();
      const known =
        row?._id ??
        (await ctx.db.insert("events", {
          ...{ day: day._id, thing: thing.key, event, etag: "", zone, whose: "yours" as const },
          ...{ from: thing.start, until: thing.end, where: thing.where },
          ...{ was: want, now: want, want: null, note: null, ours: true, link: link.id },
        }));
      jobs.push({ row: known, event, title: thing.title, where, want, isNew: !row });
    }
    return { service: service._id, lease: await lease(ctx, service, jobs.length > 0), link, jobs };
  },
});

/** False when the day has been deleted in the meantime. Then the rest of it stays out of the calendar. */
export const isWanted = internalQuery({
  args: { row: v.id("events") },
  returns: v.boolean(),
  handler: async (ctx, { row }) => (await ctx.db.get("events", row)) !== null,
});
export const added = internalMutation({
  args: { row: v.id("events"), now: slot, etag: v.string() },
  handler: async (ctx, { row, now, etag }) => {
    if (await ctx.db.get("events", row)) await ctx.db.patch("events", row, { was: now, now, etag });
  },
});
export const forget = internalMutation({
  args: { row: v.id("events") },
  handler: async (ctx, { row }) => {
    if (await ctx.db.get("events", row)) await ctx.db.delete("events", row);
  },
});
