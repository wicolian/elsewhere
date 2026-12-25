import { isFixed } from "./fixed.ts";
import { kindOf } from "./kinds.ts";
import { news, ASKS } from "./news.ts";
import { nowIn } from "./now.ts";
import { cameFrom } from "./parts.ts";
import { fitsBlock, fitTogether, inThing, isAhead, online, room, travelBetween, troubles } from "./problems.ts";
import { HOME } from "./types.ts";
import type { Trouble } from "./problems.ts";
import type { Day, Minute, Thing } from "./types.ts";
import { childIn, isErrand, nameOf, personOf } from "./words.ts";

export type Measure = {
  problems: number;
  /** Things from before that still happen today. */
  kept: number;
  /** Of those, how many got a new time, and how many somebody else does (a part of). */
  moved: number;
  handed: number;
  dropped: number;
  later: number;
  /** Person keys. Who has to say yes, and who only gets told. Nobody is in both. */
  asks: string[];
  tells: string[];
  /** Minutes over that every one of your stops can run before something breaks. At most 120. */
  slack: number;
  /** Your free minutes from now to 10 pm. */
  free: number;
  /** When your last thing ends. */
  endsAt: Minute;
  /** What today is about happens as planned: same time, same place, same person, and nobody cuts it short. */
  keptBig: boolean;
  /** Things you do while you also look after something. */
  juggled: number;
  /** Your stops away from home. */
  trips: number;
  /** Your minutes that go to work. */
  work: number;
  /** Minutes other people take off your hands. */
  helped: number;
  /** Minutes the one who helps most gives you. */
  heaviest: number;
  /** Your things that go to somebody you only have lunch or a call with today. You would ask your dad first. */
  favours: number;
  /** How often something changes hands in the middle. */
  handovers: number;
  /** Changes to things that were fine. */
  extra: number;
  /** Things that were fine and still get a new time. */
  fidgets: number;
  /** What the day gives up. A big thing counts far more than a small one, and dropping counts double. */
  lost: { work: number; home: number };
};

const EVENING = 22 * 60;
const MOST_SLACK = 120;

/** At work, part of a job, or with somebody from work. */
export const isWork = (day: Day, thing: Thing) =>
  thing.place === "work" || (kindOf(thing.title)?.job ?? false) || day.people.some((p) => p.side === "work" && p.role !== "you" && inThing(thing, p.key));

const FAMILY = /\b(?:mum|mom|mummy|mommy|dad|daddy|mother|father|gran|granny|grandma|nan|nana|grandpa|grandad|granddad|wife|husband|partner|girlfriend|boyfriend|fianc[eé]e?|brother|sister|aunt|uncle|cousin|nanny|sitter|babysitter|childminder)$/i;
/** Family, whoever is around your child, and whoever has something in hand today or comes along to help. */
const isClose = (day: Day, who: string) =>
  FAMILY.test(nameOf(day, who)) || day.things.every((t) => !inThing(t, who)) ||
  day.things.some((t) => t.doer === who || (t.with.includes(who) && (isErrand(t.title) || childIn(day, t) !== undefined)));

/** The exam, the flight, the wedding: there is no other day for it, and nobody gives it up for a dinner. */
const isOnce = (day: Day, thing: Thing) => thing.weight === 3 && isFixed(day, thing, "time") && isFixed(day, thing, "who");

/** The keys of the things with a problem. Asked for thousands of times about the same day, so it is kept. */
const brokenIn = new WeakMap<Day, Set<string>>();
function broken(day: Day): Set<string> {
  let keys = brokenIn.get(day);
  if (!keys) brokenIn.set(day, (keys = new Set(troubles(day).flatMap((t) => t.things.map((x) => x.key)))));
  return keys;
}

/** The day in numbers, next to the day it was made from. */
export function measure(before: Day, after: Day, found: Trouble[] = troubles(after, before)): Measure {
  const parts = new Map<Thing, Thing[]>();
  const old = new Map(before.things.map((t) => [t.key, t]));
  for (const t of after.things) {
    const was = old.get(t.key) ?? (t.key.includes("~") ? cameFrom(before, t) : undefined);
    if (was) parts.set(was, [...(parts.get(was) ?? []), t]);
  }

  const m = { kept: 0, moved: 0, handed: 0, dropped: 0, later: 0, helped: 0, favours: 0, handovers: 0, extra: 0, fidgets: 0, keptBig: true, lost: { work: 0, home: 0 } };
  const gives = new Map<string, number>();
  for (const was of before.things) {
    if (was.state !== "on" || !isAhead(after, was)) continue;
    const now = parts.get(was) ?? [];
    const on = now.filter((t) => t.state === "on");
    const given = on.filter((t) => t.doer !== was.doer);
    if (on.length) {
      m.kept++;
      if (on.every((t) => t.start !== was.start)) m.moved++;
      if (given.length) m.handed++;
      if (was.doer === "you") for (const t of given) {
        gives.set(t.doer!, (gives.get(t.doer!) ?? 0) + t.end - t.start);
        if (personOf(before, t.doer)?.side === "home" && !isClose(before, t.doer!)) m.favours++;
      }
      m.handovers += on.length - 1;
    } else {
      const dropped = now.every((t) => t.state === "off");
      m[dropped ? "dropped" : "later"]++;
      m.lost[isWork(before, was) ? "work" : "home"] += was.weight ** 2 * (dropped ? 2 : 1) * (isOnce(before, was) ? 4 : 1);
    }
    if (was.weight === 3 && !on.some((t) => t.doer === was.doer && t.start === was.start && t.where === was.where && t.end >= was.end)) m.keptBig = false;
    if (now.some((t) => t !== was) && !broken(before).has(was.key)) {
      m.extra++;
      if (on.length && on.every((t) => t.start !== was.start)) m.fidgets++;
    }
  }

  for (const minutes of gives.values()) m.helped += minutes;
  const heaviest = Math.max(0, ...gives.values());
  const heard = news(before, after);
  const asks = [...new Set(heard.filter((n) => ASKS.has(n.kind)).map((n) => n.who))];
  const tells = [...new Set(heard.map((n) => n.who))].filter((who) => !asks.includes(who));
  return { problems: found.length, ...m, heaviest, asks, tells, ...yourDay(after, nowIn(before)) };
}

function yourDay(day: Day, now: Minute) {
  const yours = day.things.filter((t) => t.state === "on" && isAhead(day, t) && inThing(t, "you")).sort((a, b) => a.start - b.start);
  let slack = MOST_SLACK, busy = 0, work = 0, juggled = 0, reached = now;
  for (const [i, a] of yours.entries()) {
    for (const b of yours.slice(i + 1)) {
      if (b.start >= a.end) slack = Math.min(slack, Math.max(0, room(a, b) - travelBetween(day, a, b)));
      else if (fitTogether(a, b) && !(a.light && b.light)) juggled++;
    }
    for (const block of day.blocks)
      if (block.who === "you" && block.from >= a.end && !fitsBlock(a, block)) slack = Math.min(slack, block.from - a.end);
    if (isWork(day, a)) work += a.end - Math.max(a.start, now);
    const start = Math.max(a.start, reached), end = Math.min(a.end, EVENING);
    if (end > start) busy += end - start;
    reached = Math.max(reached, a.end);
  }
  return {
    slack, juggled, work,
    free: Math.max(0, EVENING - now - busy),
    endsAt: reached,
    trips: yours.filter((t) => !online(t) && t.where !== HOME).length,
  };
}
