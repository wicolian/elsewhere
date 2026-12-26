// What is different for each person, said in a few words and ready to be drawn on a day of their own. Nobody is asked a
// question any more, they are shown this. It is worked out when the letter is written, because only then the day before and
// the day after it are both there. It says what their letter says and no more, so whoever has the link learns nothing else.
import {
  clock,
  doThing,
  expectedBy,
  HOME,
  inside,
  isWaitingFor,
  nameOf,
  news,
  ofTheirs,
  originOf,
  upper,
  without,
} from "day-rules";
import type { Day, News, Person, Thing } from "day-rules";
import type { Infer } from "convex/values";
import type { shown } from "./schema";

export type Shown = Infer<typeof shown>;

/** From here on it matters until when. */
const LONG = 90;

export function shownTo(before: Day, after: Day): Map<string, Shown[]> {
  const byPerson = new Map<string, News[]>();
  for (const one of news(before, after)) byPerson.set(one.who, [...(byPerson.get(one.who) ?? []), one]);
  return new Map(
    [...byPerson].map(([key, items]) => [
      key,
      all(
        after,
        after.people.find((one) => one.key === key)!,
        items,
      ),
    ]),
  );
}

function all(day: Day, to: Person, items: News[]): Shown[] {
  const shows: Shown[] = [];
  for (const { kind, was, now } of items.toSorted((a, b) => a.now.start - b.now.start)) {
    // The restaurant knows of a table, also when the dinner is at home now.
    const what = whatIs(to, to.role === "desk" ? (was ?? now) : now),
      last = shows.at(-1);
    // An afternoon in two halves is one afternoon.
    if (kind === "take" && last && last.what === what && last.on && last.end >= now.start) {
      last.end = Math.max(last.end, now.end);
      last.how = hours(last);
      continue;
    }
    const how = howIs(day, to, { kind, was, now }),
      same = shows.find(({ thing }) => thing === now.key);
    if (same) {
      same.how = `${same.how}, ${kind === "handed" ? how : how.charAt(0).toLowerCase() + how.slice(1)}`;
      continue;
    }
    const on = now.state === "on" && kind !== "released" && kind !== "off";
    // Leo before lunch and Leo after lunch: once they need neither, that is said once.
    if (!on && shows.some((one) => !one.on && one.what === what && one.how === how)) continue;
    shows.push({
      ...{ thing: now.key, what, how, place: now.place, on },
      ...{ start: now.start, end: now.end },
      // Where it stood is theirs to know, and for whoever is new to it there is no before.
      was: on && kind === "move" && was && was.start !== now.start ? was.start : null,
    });
  }
  return shows;
}

/** As this person knows it: your lunch with Dad is just lunch to Dad. A business only hears what it has to do with. */
function whatIs(to: Person, thing: Thing): string {
  if (to.role === "desk") {
    if (thing.place === "home" && thing.where === HOME) return "Visit";
    if (thing.place === "food") return "Table";
    if (thing.title.toLowerCase() === inside(to.name).replace(/^the /i, "").toLowerCase())
      return "Appointment";
  }
  const own = { ...thing, title: without(thing.title, to.name) };
  return upper(doThing(own) ?? own.title);
}

const hours = ({ start, end }: { start: number; end: number }) =>
  end - start >= LONG ? `${clock(start)} to ${clock(end)}` : clock(start);

function howIs(day: Day, to: Person, { kind, was, now }: Omit<News, "who">): string {
  const isDue = was?.due && isWaitingFor(was, to.key);
  switch (kind) {
    case "take":
      return now.due && !now.due.begins ? `By ${clock(expectedBy(now))}` : hours(now);
    case "drive":
      return `A lift at ${clock(now.start)}`;
    case "later":
      return "Another day";
    case "off":
      return "Not today";
    case "back":
      return `Back on, ${clock(now.start)}`;
    case "released":
      return now.state === "on" && stillIn(day, to, now)
        ? `Not from ${clock(now.start)}`
        : "Not needed any more";
    case "handed":
      return now.doer === "you" ? "Somebody else does it" : `${upper(nameOf(day, now.doer))} does it`;
    case "short":
      return `Until ${clock(now.end)}`;
    default: {
      if (isDue) return `By ${clock(expectedBy(now))}, not ${clock(expectedBy(was))}`;
      const at = now.start === was!.start ? "" : `${clock(now.start)}, not ${clock(was!.start)}`;
      if (now.where === was!.where) return at;
      const where =
        now.where === HOME
          ? "At home"
          : now.place === "online"
            ? "Online"
            : ofTheirs(`At ${now.where}`, to.name, "your");
      return at ? `${where}, ${at}` : where;
    }
  }
}

/** Jo takes the afternoon, and Dad still has the morning. */
const stillIn = (day: Day, { key }: Person, thing: Thing) =>
  day.things.some(
    (one) =>
      one !== thing &&
      one.state === "on" &&
      originOf(one.key) === originOf(thing.key) &&
      (one.doer === key || one.with.includes(key)),
  );
