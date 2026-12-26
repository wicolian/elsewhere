import { clock } from "../src/index.ts";
import type { Day, Firm, Person, Thing } from "../src/index.ts";
import { childWaits, slowProblems } from "../test/slow.ts";
import type { MadeUp } from "./day.ts";
import type { Truth } from "./ideas.ts";
import { noWay } from "./no-way.ts";

const HOME = "Home",
  ONLINE = "Online";
const SEVEN = 7 * 60,
  TEN_PM = 22 * 60;
/** Nobody takes turns every five minutes. */
export const SHORTEST_TURN = 15;
const lengthOf = (t: Thing) => t.end - t.start;

/**
 * Everything wrong with a plan, whoever made it. Empty: the plan works.
 * It shares no code with the planner, its levers or its checker, and it knows what they are not told: when a shop is open, and what nobody can do for you.
 */
export function referee(made: MadeUp, after: Day): string[] {
  const { day } = made,
    wrong = [...slowProblems(after)];
  for (const was of day.things) {
    const parts = after.things
      .filter((t) => t.key.split("~")[0] === was.key)
      .sort((a, b) => a.start - b.start);
    const on = parts.filter((t) => t.state === "on"),
      say = (what: string) => wrong.push(`${was.title}: ${what}`);
    if (!parts.length) say("is missing");
    if (was.end <= day.minute) {
      if (JSON.stringify(parts) !== JSON.stringify([was])) say("is over, and changed all the same");
      continue;
    }
    const [first, last] = [on[0], on[on.length - 1]];
    if (
      was.state === "on" &&
      !on.length &&
      firmOf(made, was, "today") &&
      !wrong.includes(`nobody: ${was.key}`)
    )
      say("has to happen today, and does not");
    if (!first || !last || was.state !== "on") continue;

    const isMoved = first.start !== was.start || last.end !== was.end,
      real = truthOf(made, was);
    const when = whyNotAt(made, was, first.start, last.end);
    if (when) say(when);
    for (const [i, part] of on.entries()) {
      if (i && part.start !== on[i - 1]!.end) say("has a gap between its parts");
      if (on.length > 1 && lengthOf(part) < SHORTEST_TURN)
        say(`has a part of only ${lengthOf(part)} minutes`);
    }
    const next = after.things.find((t) => t.title === real.before && t.state === "on");
    if (next && isMoved && last.end > next.start) say(`comes after ${next.title}`);

    for (const part of on) {
      const isAway = part.where === was.where && part.place === was.place;
      // Closed is closed all day. A checker that only looks at the new day can't know that it ever was.
      if (isAway && was.stuck && !part.stuck && !isLater(was, first.start, last.end))
        say(`still can't happen there. ${was.stuck}`);
      if (!isAway && !otherPlaces(made, was).some((p) => p.where === part.where))
        say(`makes no sense at ${part.where}`);
      if (
        isMoved &&
        isAway &&
        (part.start < Math.min(real.open[0], was.start) || part.end > Math.max(real.open[1], was.end))
      )
        say(`is closed from ${clock(part.start)} to ${clock(part.end)}`);
      if (notThereYet(made, part)) say(`you can't be at ${part.where} by ${clock(part.start)}`);
      const doer = day.people.find((p) => p.key === part.doer),
        who = doer && whyNotBy(made, was, doer, part.start);
      if (who) say(who);
      const left = needed(made, was).find((key) => key !== part.doer && !part.with.includes(key));
      if (left) say(`goes on without ${day.people.find((p) => p.key === left)?.name}`);
    }
  }
  for (const { key, name } of day.people)
    if (isOwnDay(day, name) && helpsOut(day, after, key) && !noWay(without(made, key)))
      wrong.push(`${name} is asked to help out on ${name}'s birthday`);
  // A friend on a video call may sit in another country.
  for (const { key, name, side } of day.people)
    if (
      side === "home" &&
      isOnlyOnline(day, key) &&
      helpsOut(day, onSite(after), key) &&
      !noWay(without(made, key))
    )
      wrong.push(`${name} is only in a call today, and is asked to come over`);
  return wrong;
}
const onSite = (day: Day): Day => ({ ...day, things: day.things.filter((t) => t.place !== "online") });

const isOwnDay = (day: Day, name: string) =>
  day.things.some((t) => t.state === "on" && /birthday/i.test(t.title) && isNamed(t.title, name));
const helpsOut = (day: Day, after: Day, who: string) =>
  after.things.some(
    (t) =>
      t.state === "on" &&
      t.doer === who &&
      day.things.find((was) => was.key === t.key.split("~")[0])?.doer !== who,
  );
/** The same day when this person can't be asked. */
const without = (made: MadeUp, who: string): MadeUp => ({
  ...made,
  day: {
    ...made.day,
    people: made.day.people.map((p) => (p.key === who ? { ...p, saidNo: true as const } : p)),
  },
});

/** What nobody can change: what the day says, what is true even when the day forgot to say it, and whatever a child is waiting for. */
export const firmOf = (made: MadeUp, was: Thing, what: Firm): boolean =>
  was.firm.includes(what) ||
  (made.truth.get(was.key)?.firm.includes(what) ?? false) ||
  (what !== "who" && !(what === "place" && was.light) && childWaits(made.day, was));

/** Trouble has no truth of its own: what came with it is as firm as it says. */
export const truthOf = ({ truth }: MadeUp, was: Thing): Truth =>
  truth.get(was.key) ?? {
    own: was.firm.includes("who"),
    online: was.place === "work",
    home: was.place === "home",
    open: [0, 36 * 60],
    least: lengthOf(was),
    by: was.place === "work" ? "work" : "home",
    before: null,
    firm: was.firm,
  };

/** Why somebody can't do a thing for whoever does it now. You can take anything back, and it is no news that the doer does it. */
export function whyNotBy(made: MadeUp, was: Thing, person: Person, start: number): string | null {
  const real = truthOf(made, was),
    { name, role, side } = person;
  if (person.key === was.doer || role === "you") return null;
  if (person.saidNo) return `was handed to ${name}, who said no today`;
  if (real.own || firmOf(made, was, "who")) return `can't be done by ${name}`;
  if (role !== "adult") return `is not what ${name} is for`;
  if (real.by !== "anybody" && real.by !== side)
    return real.by === "work"
      ? `is a job, and ${name} is not a colleague`
      : `is not what ${name} from work does for you`;
  // Whoever comes in at the station at nine sits on a train at three.
  const comesIn = made.day.things.find(
    (t) => t.state === "on" && t.title.startsWith(`Pick up ${name} from the `),
  );
  if (comesIn && ["station", "airport"].includes(comesIn.place) && start < comesIn.end)
    return `needs ${name}, who only comes in at ${clock(comesIn.start)}`;
  // "Pick up Sam" is about Sam. "Meet Ann with Sam" is something Sam could also do alone.
  return isNamed(was.title.replace(/ with .*/, ""), name) ? `is about ${name}` : null;
}

const isOnlyOnline = (day: Day, who: string) => {
  if (day.things.some((t) => t.doer === who)) return false;
  const places = day.things.filter((t) => t.with.includes(who)).map((t) => t.place);
  return places.length > 0 && !places.some((place) => place !== "online");
};

/** A cancelled flight can be swapped for a later one, but there is none five minutes after it. Nothing else with a fixed time moves. */
export const isLater = (was: Thing, start: number, end: number): boolean =>
  was.stuck !== null &&
  !NO_RIDES.test(was.stuck) &&
  !/^pick up/i.test(was.title) &&
  (was.place === "airport" || was.place === "station") &&
  start >= was.start + (was.place === "airport" ? 60 : 30) &&
  end - start === lengthOf(was);

/** Then there is no later one either. */
const NO_RIDES =
  /\bstrike\b|\b(?:trains|flights) are\b|\bno (?:trains|flights)\b|\b(?:airport|station) is closed\b/i;

/** Why a thing can't run from `start` to `end`. */
export function whyNotAt(made: MadeUp, was: Thing, start: number, end: number): string | null {
  if (start === was.start && end === was.end) return null;
  const { day, truth } = made,
    least = Math.min(truth.get(was.key)?.least ?? lengthOf(was), lengthOf(was)),
    starts = day.things.map((t) => t.start);
  if (firmOf(made, was, "time") && !isLater(was, start, end))
    return `has a fixed time, and is now from ${clock(start)} to ${clock(end)}`;
  if (start !== was.start && start < day.minute) return "moved into the past";
  if (start < Math.min(SEVEN, ...starts) || start > Math.max(TEN_PM, ...starts))
    return `is in the night now, at ${clock(start)}`;
  return end - start < least ? `is only ${end - start} minutes long` : null;
}

/**
 * Right now you are where your last thing was, or at home, and the way takes its time. When the day had you there by then, you may be at the door.
 * What the day itself says about where you are is not for here: the slow checker reads that.
 */
export function notThereYet({ day }: MadeUp, part: Thing): boolean {
  const isYours = (t: Thing) => t.place !== "online" && (t.doer === "you" || t.with.includes("you"));
  if (day.minute < 0 || !isYours(part) || part.start >= day.minute + day.travel) return false;
  const yours = day.things.filter(isYours),
    begun = yours.filter((t) => t.state === "on" && t.start <= day.minute).sort((a, b) => a.end - b.end),
    last = begun[begun.length - 1];
  if (
    yours.some((t) => t.where === part.where && t.start <= part.start && t.end > day.minute) ||
    day.blocks.some((b) => b.who === "you" && b.from <= day.minute && b.until >= day.minute)
  )
    return false;
  if (!last) return part.where !== HOME;
  const minutesAgo = day.minute - last.end;
  return minutesAgo >= 0 && part.where !== last.where && (last.where === HOME || minutesAgo < day.travel);
}

/** Where else a thing can happen. */
export function otherPlaces(made: MadeUp, was: Thing): Pick<Thing, "place" | "where">[] {
  const real = truthOf(made, was);
  if (firmOf(made, was, "place")) return [];
  return [
    ...(real.online ? [{ place: "online" as const, where: ONLINE }] : []),
    ...(real.home ? [{ place: "home" as const, where: HOME }] : []),
  ];
}

/** Who has to be there, next to whoever does it. Only the restaurant can stay away, when dinner is at home. */
export const needed = ({ day }: MadeUp, was: Thing): string[] =>
  was.with.filter((key) => day.people.some((p) => p.key === key && p.role !== "desk"));

const isNamed = (title: string, name: string) => new RegExp(`\\b${name}\\b`).test(title);
