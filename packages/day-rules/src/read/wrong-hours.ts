// "Bruno can only talk at 5", "the client is only free after 4": the hours somebody has for what you do together. An exact
// hour is the new time of it. Anything wider keeps them out of the other hours, and every planner picks its own time there.
import { inThing, isAhead } from "../problems.ts";
import type { Person, Thing } from "../types.ts";
import { clock, nameThing } from "../words.ts";
import { MIDNIGHT } from "./clause.ts";
import type { Clause } from "./clause.ts";
import type { Time } from "./times.ts";

const TALKS = /\b(?:talk|speak|chat|call|phone)\b/,
  IS_TALK = /\b(?:call|chat|talk|phone|ring|zoom|facetime|catch.?up|1:1|meeting|interview)\b/i,
  LEAVES = /\b(?:leave|go|be off|be gone|get away|be home|be back)\b[^\d]*\bby\b/,
  CANT_BEFORE = /\b(?:can't|cannot|can not|won't|couldn't)\b[^,]*\bbefore\b/;

export function onlyThen(c: Clause): boolean {
  const time = c.times.at(-1)!,
    who = c.people.all.find((p) => p.role !== "you" && c.says(p)) ?? c.named(),
    thing = about(c, who);
  if (!thing) return false;
  const open = opens(c, time),
    at = c.nearest(time, thing),
    long = thing.end - thing.start;
  // "Tom can only do 6 and has to leave by 8"
  const [first] = c.times;
  if (first !== time && open === "until" && LEAVES.test(c.low)) {
    const start = c.nearest(first!, thing);
    return c.reschedule(thing, start, at > start ? at : start + long);
  }
  // The call was at 11 and it is 2 now: whoever says this did not have it yet.
  const isOver = !isAhead(c.day, thing);
  if (open === null || (isOver && open === "from" && at > c.now)) return c.reschedule(thing, at, at + long);
  if (who && who.role !== "you" && inThing(thing, who.key)) {
    if (open === "until") return c.block(who, at, MIDNIGHT, null);
    return at <= c.now || c.block(who, c.now, at, null);
  }
  // Nobody we know by name, like the client in "pitch to the client". So it is the thing that has other hours.
  if (open === "from" ? thing.start >= at : thing.end <= at) return true;
  const start = open === "from" ? at : at - long;
  if (start < c.now) return c.stuck(thing);
  c.guess(`I put ${nameThing(thing)} at ${clock(start)}.`);
  return c.reschedule(thing, start, start + long);
}

/** Which side of the hour they have time on. Null: that hour and no other. "Can't do it before 2" is from 2 on. */
function opens(c: Clause, time: Time): "from" | "until" | null {
  if (CANT_BEFORE.test(c.low) || time.role === "after" || /^from\b/.test(c.low.slice(time.from)))
    return "from";
  return time.role === "until" || time.role === "by" ? "until" : null;
}

/** What they do with you: the one thing the sentence names, or else what this person is in, and a call before a dinner. */
function about(c: Clause, who: Person | null): Thing | null {
  const named = c.about ?? c.thing(null, { onlyByName: true });
  if (!who || who.role === "you") return named;
  const all = c.day.things.filter((t) => t.state === "on" && inThing(t, who.key)),
    ahead = all.filter((t) => isAhead(c.day, t)),
    theirs = ahead.length ? ahead : all;
  if (named && (theirs.includes(named) || !theirs.length)) return named;
  return (TALKS.test(c.low) ? theirs.find((t) => IS_TALK.test(t.title)) : undefined) ?? theirs[0] ?? null;
}
