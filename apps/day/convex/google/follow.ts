// A day follows its calendar. One rule: what somebody changed here stays, and everything else is what the calendar says.
// Only rules: nothing here asks anybody or writes anything.
import { clock, list } from "day-rules";
import type { Block, Day, Thing } from "day-rules";
import type { Doc } from "../_generated/dataModel";
import { bringIn, isSame, SHORTEST, slotOf, titleOf, wanted, whereIs, whoseIs, whyNot } from "./events";
import type { Contact, Event, Slot } from "./events";
import { LocalDay } from "./zones";

type Row = Doc<"events">;
/** What we say about a thing you changed here, when the calendar has let go of it. */
export const GONE = "is not on this day in your calendar any more.";
type NewRow = ReturnType<typeof bringIn>["rows"][number];
export type Followed = {
  day: Day;
  /** What we know of these events now. */
  known: { id: Row["_id"]; now: Partial<Row> }[];
  /** Nothing hangs on these any more. */
  gone: Row["_id"][];
  rows: NewRow[];
  /** What happened, for people. Not everything is worth saying: compare the days to know whether anything is different. */
  says: string[];
  /** Why not everything is in it. */
  noRoom: string | null;
};

type Seen = {
  /** What is on around this day, and whether that is all of it. */
  events: readonly Event[];
  isAll: boolean;
  /** The connection these were read through. */
  link: string;
  contacts: readonly Contact[];
  /** Things somebody has had a message about. They stay on the day, crossed out. */
  told: ReadonlySet<string>;
};

export function follow(before: Day, rows: readonly Row[], local: LocalDay, seen: Seen): Followed {
  const { events, isAll, link, contacts, told } = seen;
  const live = new Map(events.map((event) => [event.id, event]));
  const known: Followed["known"] = [],
    gone: Followed["gone"] = [],
    says: string[] = [];
  let day = before;
  const change = (key: string, to: Partial<Thing>) => {
    day = { ...day, things: day.things.map((one) => (one.key === key ? { ...one, ...to } : one)) };
  };

  for (const row of rows) {
    const event = live.get(row.event),
      thing = before.things.find(({ key }) => key === row.thing);
    if (!row.etag) {
      // We made it and never heard back, and here it is.
      if (event)
        known.push({ id: row._id, now: { was: slotOf(event), now: slotOf(event), etag: event.etag, link } });
      continue;
    }
    const there = new LocalDay(local.midnight, row.zone),
      want = wanted(row, thing, before.people, there);
    const isOurTime = !isSameTime(want, row.now),
      isOurs = isOurTime || !isSame(want, row.now) || (thing !== undefined && thing.where !== row.where);

    // Whatever cannot be found through another connection may still be there. It is only gone when this one had it.
    if (!event && (!isAll || row.link !== link)) continue;
    const now = event && slotOf(event);
    if (!event || !now || leaves(event, row, there)) {
      if (!thing) gone.push(row._id);
      else if (isOurs) {
        const note = `${thing.title} ${GONE}`;
        if (row.note !== note) known.push({ id: row._id, now: { note } });
      } else {
        gone.push(row._id);
        if (thing.state !== "on") continue;
        if (told.has(thing.key)) change(thing.key, { state: "off", firm: [] });
        else day = { ...day, things: day.things.filter(({ key }) => key !== thing.key) };
        says.push(`${thing.title} is off.`);
      }
      continue;
    }

    if (row.want && isSame(now, row.want)) {
      // The last time we wrote this and never heard back. Then it was us, and nothing has moved.
      known.push({ id: row._id, now: { now, etag: event.etag, link, want: null, note: null } });
      continue;
    }
    const whose = whoseIs(event);
    if (event.etag === row.etag) {
      if (row.link !== link || row.note?.endsWith(GONE))
        known.push({ id: row._id, now: { link, note: null } });
      continue;
    }
    const [from, until] = minutesOf(event, there);
    // A mark we put behind the name is still ours. A new name is theirs.
    const moved = !isSameTime(now, row.now);
    const was: Slot = {
      ...(moved ? now : row.was),
      title: now.title === row.now.title ? row.was.title : now.title,
      free: now.free === row.now.free ? row.was.free : now.free,
    };
    const spot = row.ours ? null : whereIs(event, before.people, thing);
    const isElsewhere = !!spot && !!thing && spot.where !== row.where && thing.where === row.where;
    known.push({
      id: row._id,
      now: {
        ...{ was, now, etag: event.etag, whose, link, want: null, note: null },
        ...(moved ? { from, until } : {}),
        ...(isElsewhere ? { where: spot.where } : {}),
      },
    });
    if (!thing) continue;
    if (isElsewhere) change(thing.key, spot);
    if (now.title !== row.now.title) change(thing.key, { title: titleOf(event) });
    if (moved && !isOurTime) {
      // Whoever moved it meant it. No plan puts it back where it was.
      const firm = [...new Set([...thing.firm, "time" as const])];
      change(thing.key, { start: from, end: until, firm, stuck: null });
      if (thing.state === "on")
        says.push(
          from === thing.start
            ? `${thing.title} ends at ${clock(until)}.`
            : `${thing.title} moved to ${clock(from)}.`,
        );
    } else if (isElsewhere && thing.state === "on") says.push(`${thing.title} is at ${spot.where} now.`);
  }

  const isKnown = new Set(rows.map(({ event }) => event));
  const fresh = events
    .filter((event) => !isKnown.has(event.id) && !whyNot(event))
    .sort((a, b) => Date.parse(a.start!.dateTime!) - Date.parse(b.start!.dateTime!));
  // What began the night before is read from the start every time. It has no row that says where it came from.
  const night = isAll ? day.blocks.filter((one) => !isNight(one)) : day.blocks;
  const brought = bringIn(
    { ...day, blocks: night },
    fresh,
    local,
    contacts,
    isKnown,
    new Set(rows.map(({ thing }) => thing)),
  );
  const isHere = new Set(day.things.map(({ key }) => key));
  says.push(
    ...brought.rows.flatMap(({ thing, from }) => {
      if (isHere.has(thing)) return [];
      const { title } = brought.day.things.find(({ key }) => key === thing)!;
      return `${title} is new at ${clock(from)}.`;
    }),
  );
  return {
    day: {
      ...brought.day,
      blocks: sameAs(before.blocks, brought.day.blocks),
      people: brought.day.people.length === before.people.length ? before.people : brought.day.people,
    },
    ...{ known, gone, says },
    rows: brought.rows.map((row) => ({ ...row, link })),
    noRoom: brought.noRoom,
  };
}

/** It is over there no more, or not on this day, or not something that takes your time. */
function leaves(event: Event, row: Row, local: LocalDay): boolean {
  const why = whyNot(event);
  // "Not today" is what we wrote ourselves, and then it does not take your time either.
  if (why)
    return !(
      event.start?.dateTime &&
      isSame(slotOf(event), row.now) &&
      event.status !== "cancelled" &&
      row.now.free
    );
  const [from, until] = minutesOf(event, local);
  return from < 0 || from >= 24 * 60 || until - from >= 24 * 60;
}
function minutesOf(event: Event, local: LocalDay): [number, number] {
  const from = local.minute(Date.parse(event.start!.dateTime!));
  return [from, Math.max(local.minute(Date.parse(event.end!.dateTime!)), from + SHORTEST)];
}
const isSameTime = (a: Slot, b: Slot) =>
  Date.parse(a.start.dateTime) === Date.parse(b.start.dateTime) &&
  Date.parse(a.end.dateTime) === Date.parse(b.end.dateTime);

/** The blocks `bringIn` makes of what goes on from the day before. */
const isNight = ({ who, from, key, why }: Block) =>
  who === "you" && from === 0 && key.startsWith("before-") && / goes on until /.test(why);
/** The old ones when nothing is different, so that nothing is written. */
function sameAs(before: Block[], now: Block[]): Block[] {
  const old = new Map(before.map((one) => [one.key, one]));
  const same = now.map((one) => {
    const was = old.get(one.key);
    return was && was.from === one.from && was.until === one.until && was.why === one.why ? was : one;
  });
  return same.length === before.length && same.every((one) => before.includes(one)) ? before : same;
}

/** "Big pitch moved to 3 pm." Two of them at most: this is a headline. */
export const headline = (says: readonly string[]) =>
  says.length > 2 ? `${says.length} things changed in your calendar.` : `${list(says.map(bareOf))}.`;
const bareOf = (says: string) => says.replace(/\.$/, "");
