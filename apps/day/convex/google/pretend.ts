// A made-up calendar for whoever has not connected one: a meeting moves in it, the town breaks, and the eight are on it. The
// events are made up. What happens with them is the same code that follows a real calendar.
// elsewhere-ignore-file: a day begins and follows here, and no plan is open yet
import { v } from "convex/values";
import { checkVisitor, enter, refuse } from "../access";
import type { Doc } from "../_generated/dataModel";
import { mutation } from "../_generated/server";
import { startAsk } from "../ask";
import { begin, EMPTY } from "../days";
import { atMostForAll } from "../limits";
import { load } from "../rows";
import type { Event } from "./events";
import { follow } from "./follow";
import { isFollowing } from "./following";
import { settle } from "./sync";
import { LocalDay } from "./zones";

const HOUR = 3_600_000;
/** It is always eight in the morning in there, as in the samples. Which date it is over there does not matter. */
const DATE = Date.UTC(2027, 0, 12);
const time = (hour: number) => ({ dateTime: new Date(DATE + hour * HOUR).toISOString(), timeZone: "UTC" });
const event = (id: string, summary: string, from: number, until: number): Event => ({
  ...{ id, summary, status: "confirmed", etag: `"${from}"`, start: time(from), end: time(until) },
  organizer: { self: true },
});
const PITCH = "pitch",
  MOVED_TO = 15;
const EVENTS = [
  event("standup", "Standup", 9, 9.25),
  event(PITCH, "Big pitch", 11, 12),
  event("bank", "Call the bank", 13, 13.25),
  event("school", "Pick up Leo", 15, 15.5),
  event("dinner", "Dinner with Sam", 19, 20),
];
const AFTER = EVENTS.map((one) =>
  one.id === PITCH ? event(PITCH, one.summary!, MOVED_TO, MOVED_TO + 1) : one,
);
const seen = (events: Event[]) => ({
  ...{ events, isAll: true, link: "pretend", contacts: [], told: new Set<string>() },
});
const local = new LocalDay(DATE, "UTC");

/** A day of your own that came out of the made-up calendar. */
export const start = mutation({
  args: { visitor: v.string() },
  returns: v.id("days"),
  handler: async (ctx, { visitor }) => {
    checkVisitor(visitor);
    if (!isFollowing()) refuse("Calendars are not followed here.");
    await atMostForAll(ctx, "day", visitor, {
      visitor: "That is a lot of new days.",
      all: "That is all the new days we can start today.",
    });
    const now = Date.now();
    const row = await begin(ctx, { visitor, account: null, sample: null, midnight: now - 8 * HOUR }, EMPTY);
    await settle(ctx, row, EMPTY, follow(EMPTY, [], local, seen(EVENTS)), false);
    await ctx.db.insert("visits", { day: row._id, at: now });
    return row._id;
  },
});

/** The meeting moves over there, and the day here goes with it. Pressed twice, it has already moved. */
export const move = mutation({
  args: { day: v.id("days"), visitor: v.string() },
  returns: v.null(),
  handler: async (ctx, { day: id, visitor }) => {
    const { day: row } = await enter(ctx, id, { visitor }, "change");
    // Nothing of this is written down with the day, so that it never gets near a calendar that is real.
    const rows = follow(EMPTY, [], local, seen(EVENTS)).rows as unknown as Doc<"events">[];
    const before = await load(ctx, row);
    if (!before.things.some(({ key, start: at }) => key === rows[1]!.thing && at === rows[1]!.from))
      return null;
    await settle(ctx, row, before, follow(before, rows, local, seen(AFTER)), true);
    await startAsk(ctx, id, { visitor }, { byRules: true });
    return null;
  },
});
