// What it means when somebody says no, in a sentence for the person whose day it is. It is worked out when the question is
// asked, because only then the day before and the day after it are both there.
import {
  clock,
  doThing,
  expectedBy,
  isWaitingFor,
  nameThing,
  needsMoreTime,
  ofTheirs,
  without,
} from "day-rules";
import type { Day } from "day-rules";

/** From here on the rules say from when until when, and not just when. */
const LONG = 90;

export type IfNo = { thing: string; says: string }[];

export function ifNo(before: Day, after: Day, to: string, about: string[]): IfNo {
  const person = after.people.find(({ key }) => key === to);
  return after.things
    .filter(({ key, state }) => state === "on" && about.includes(key))
    .map((now) => {
      const name = person?.name ?? "They",
        was = before.things.find(({ key }) => key === now.key);
      const thing = { title: without(now.title, name) };
      // They were asked for more time, and no more than that.
      if (was?.due && isWaitingFor(was, to) && needsMoreTime(was, now))
        return { thing: now.key, says: `${name} needs ${nameThing(thing)} by ${clock(expectedBy(was))}.` };
      // Somebody who can't look after Leo until 3:30 may well do it later. For a quick thing the hour does not matter.
      const isNew = !was || (was.doer !== to && now.doer === to),
        lasts = now.light || now.end - now.start >= LONG;
      const spot = isNew
        ? now.doer === to && lasts
          ? `from ${clock(now.start)} to ${clock(now.end)}`
          : null
        : was.where !== now.where
          ? now.place === "home"
            ? "at home"
            : now.place === "online"
              ? "online"
              : ofTheirs(`at ${now.where}`, name, "their")
          : was.start !== now.start
            ? `at ${clock(now.start)}`
            : null;
      // A business is asked about a time or a place, and it has only the one thing with you.
      if (person?.role === "desk")
        return { thing: now.key, says: `${name} ${spot ? `can't do it ${spot}` : "said no"}.` };
      if (after.friend && now.ride === to && now.doer !== to)
        return { thing: now.key, says: `${name} can't drive you.` };
      const act = doThing(thing),
        // Their own words may be a whole sentence: "Tyler telephones you".
        called = after.friend ? `“${thing.title}”` : nameThing(thing);
      if (act) return { thing: now.key, says: `${name} can't ${[act, spot].filter(Boolean).join(" ")}.` };
      return {
        thing: now.key,
        says: spot ? `${name} can't do ${called} ${spot}.` : `${name} said no to ${called}.`,
      };
    });
}

/** The reason the next letters give to everybody else. Who said no is nobody else's business. */
export const FELL_THROUGH = "One of your plans fell through.";
