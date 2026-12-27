import { isFixed, isJob, isWork } from "./fixed.ts";
import { isBorrowed, missing } from "./gear.ts";
import { news, needsAnswer } from "./news.ts";
import { nowIn } from "./now.ts";
import { cameFrom } from "./parts.ts";
import { fitsBlock, fitTogether, inThing, isAhead, online, room, wayBetween, troubles } from "./problems.ts";
import { unheard } from "./to-tell.ts";
import { HOME } from "./types.ts";
import type { Trouble } from "./problems.ts";
import type { Day, Minute, Thing } from "./types.ts";
import { eased } from "./wishes/wished.ts";
import { childIn, isDear, isErrand, nameOf, personOf } from "./words.ts";

export type Measure = {
  problems: number;
  /** Things from before that still happen today. */
  kept: number;
  /** Of those, how many got a new time, and how many somebody else does (a part of). */
  moved: number;
  /** By how many minutes, all of them together. */
  shifted: number;
  handed: number;
  dropped: number;
  later: number;
  /** Person keys. Who has to say yes, and who only gets told. Nobody is in both. */
  asks: string[];
  tells: string[];
  /** Minutes over that every one of your stops can run before something breaks. At most 120. */
  slack: number;
  /** Your free minutes from now to 10 pm. Whatever comes after 10 counts against them, so a party that moves into the night frees nothing. */
  free: number;
  /** When your last thing ends. */
  endsAt: Minute;
  /** What today is about happens as planned: same time, same place, same person, and nobody cuts it short. */
  keptBig: boolean;
  /** What today is about does not happen, which counts double, or somebody else does it, or a part of it. */
  gaveUpBig: number;
  /** Things that are not as they were. */
  changed: number;
  /** Things that somebody other than you does now, and did not before. */
  takenOver: number;
  /** Things with your family or friends that don't happen today. */
  letDown: number;
  /** People outside the day whom you have to tell yourself. */
  outside: number;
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
  /** Your things that go to somebody you only have lunch or a call with today, or to your boss. You would ask your dad first, or a colleague. */
  favours: number;
  /** How often something changes hands in the middle. */
  handovers: number;
  /** Changes to things that were fine. */
  extra: number;
  /** Things that were fine and still get a new time. */
  fidgets: number;
  /** Things that were fine and don't happen today. */
  spoiled: number;
  /** What the day gives up. A big thing counts far more than a small one, and dropping counts double. */
  lost: { work: number; home: number };
};

const EVENING = 22 * 60;
const MOST_SLACK = 120;

const FAMILY =
  /\b(?:mum|mom|mummy|mommy|dad|daddy|mother|father|gran|granny|grandma|nan|nana|grandpa|grandad|granddad|wife|husband|partner|girlfriend|boyfriend|fianc[eé]e?|brother|sister|aunt|uncle|cousin|nanny|sitter|babysitter|childminder)$/i;
export const isFamily = (name: string) => FAMILY.test(name);
/** They can do your pitch. You would still rather ask somebody else. */
const ABOVE = /\b(?:boss|manager|client|customer)\b/i;
/** Family, whoever is around your child, and whoever has something in hand today or comes along to help. */
const isClose = (day: Day, who: string) =>
  isFamily(nameOf(day, who)) ||
  day.things.every((t) => !inThing(t, who)) ||
  day.things.some(
    (t) => t.doer === who || (t.with.includes(who) && (isErrand(t.title) || childIn(day, t) !== undefined)),
  );

/** The exam, the flight, the wedding: there is no other day for it, and nobody gives it up for a dinner. */
const isOnce = (day: Day, thing: Thing) =>
  thing.weight === 3 && isFixed(day, thing, "time") && isFixed(day, thing, "who");

/** Nobody walks out in the middle of a shift when it can be helped. */
const COUNTS_WHEN_BEGUN = 4;
/** And nobody stays away from the exam, or from a shift that they could very well do. */
const COUNTS_ONCE = 10;
const isShift = (day: Day, thing: Thing) =>
  isJob(thing) && isFixed(day, thing, "time") && (!broken(day).has(thing.key) || isOnlyInTheWay(day, thing));
/** A nurse goes to work, and the parcel and their own teeth wait. */
const isOnlyInTheWay = (day: Day, shift: Thing) =>
  troubles(day, day).every(
    ({ kind, things }) =>
      !things.includes(shift) ||
      (kind === "clash" &&
        things.every(
          (one) =>
            one === shift ||
            (!one.with.some((who) => personOf(day, who)?.role !== "desk") && !isFixed(day, one, "today")),
        )),
  );

/** The keys of the things with a problem. Asked for thousands of times about the same day, so it is kept. */
const brokenIn = new WeakMap<Day, Set<string>>();
function broken(day: Day): Set<string> {
  let keys = brokenIn.get(day);
  if (!keys)
    brokenIn.set(day, (keys = new Set(troubles(day, day).flatMap((t) => t.things.map((x) => x.key)))));
  return keys;
}

/** The day in numbers, next to the day it was made from. */
export function measure(real: Day, made: Day, found: Trouble[] = troubles(made, real)): Measure {
  const before = eased(real),
    after = eased(made);
  const parts = new Map<Thing, Thing[]>();
  const old = new Map(before.things.map((t) => [t.key, t]));
  for (const t of after.things) {
    const was = old.get(t.key) ?? (t.key.includes("~") ? cameFrom(before, t) : undefined);
    if (was) parts.set(was, [...(parts.get(was) ?? []), t]);
  }

  const lent = new Set<string>();
  const m = {
    kept: 0,
    moved: 0,
    shifted: 0,
    handed: 0,
    dropped: 0,
    later: 0,
    helped: 0,
    favours: 0,
    handovers: 0,
    extra: 0,
    fidgets: 0,
    spoiled: 0,
    changed: 0,
    takenOver: 0,
    gaveUpBig: 0,
    letDown: 0,
    keptBig: true,
    lost: { work: 0, home: 0 },
  };
  const gives = new Map<string, number>();
  for (const was of before.things) {
    if (was.state !== "on" || !isAhead(after, was)) continue;
    const now = parts.get(was) ?? [];
    const on = now.filter((t) => t.state === "on");
    const given = on.filter((t) => t.doer !== was.doer);
    if (on.length) {
      m.kept++;
      if (on.every((t) => t.start !== was.start)) {
        m.moved++;
        m.shifted += Math.min(...on.map((t) => Math.abs(t.start - was.start)));
      }
      if (given.length) m.handed++;
      if (given.some((t) => t.doer !== "you")) m.takenOver++;
      if (was.doer === "you")
        for (const t of given) {
          gives.set(t.doer!, (gives.get(t.doer!) ?? 0) + t.end - t.start);
          if (
            personOf(before, t.doer)?.side === "home"
              ? !isClose(before, t.doer!)
              : ABOVE.test(nameOf(before, t.doer))
          )
            m.favours++;
        }
      m.handovers += on.length - 1;
    } else {
      const dropped = now.every((t) => t.state === "off");
      m[dropped ? "dropped" : "later"]++;
      m.lost[isWork(before, was) ? "work" : "home"] +=
        was.weight ** 2 *
        (dropped ? 2 : 1) *
        (isOnce(before, was) || isShift(before, was) ? COUNTS_ONCE : 1) *
        (was.start < before.minute ? COUNTS_WHEN_BEGUN : 1);
    }
    if (!on.length && [was.doer, ...was.with].some((p) => isDear(before, p))) m.letDown++;
    if (was.weight === 3) m.gaveUpBig += !on.length ? 2 : given.length ? 1 : 0;
    if (
      was.weight === 3 &&
      !on.some(
        (t) => t.doer === was.doer && t.start === was.start && t.where === was.where && t.end >= was.end,
      )
    )
      m.keptBig = false;
    // A lift is help as well, and nobody does anything for it but drive.
    const driver = now.find(({ ride }) => ride !== was.ride && personOf(before, ride ?? null))?.ride;
    if (driver) {
      m.takenOver++;
      gives.set(driver, (gives.get(driver) ?? 0) + before.travel);
    }
    const isLent = now.length === 1 && isBorrowed(was, now[0]!);
    if (isLent) lent.add(missing(was)!);
    if (isLent ? now[0]!.start !== was.start : now.some((t) => t !== was)) m.changed++;
    if (now.some((t) => t !== was) && !broken(before).has(was.key)) {
      m.extra++;
      if (!on.length) m.spoiled++;
      if (on.length && on.every((t) => t.start !== was.start)) m.fidgets++;
    }
  }

  m.changed += lent.size;
  for (const minutes of gives.values()) m.helped += minutes;
  const heaviest = Math.max(0, ...gives.values());
  const heard = news(before, after);
  const asks = [...new Set(heard.filter(needsAnswer).map((n) => n.who))];
  const tells = [...new Set(heard.map((n) => n.who))].filter((who) => !asks.includes(who));
  return {
    problems: found.length,
    ...m,
    heaviest,
    asks,
    tells,
    outside: new Set(unheard(before, after).map((u) => u.who)).size,
    ...yourDay(after, nowIn(before)),
  };
}

function yourDay(day: Day, now: Minute) {
  const yours = day.things
    .filter((t) => t.state === "on" && isAhead(day, t) && inThing(t, "you"))
    .sort((a, b) => a.start - b.start);
  let slack = MOST_SLACK,
    busy = 0,
    work = 0,
    juggled = 0,
    reached = now;
  for (const [i, a] of yours.entries()) {
    for (const b of yours.slice(i + 1)) {
      if (b.start >= a.end) slack = Math.min(slack, Math.max(0, room(a, b) - wayBetween(day, a, b)));
      else if (fitTogether(a, b) && !(a.light && b.light)) juggled++;
    }
    for (const block of day.blocks)
      if (block.who === "you" && block.from >= a.end && !fitsBlock(a, block))
        slack = Math.min(slack, block.from - a.end);
    if (isWork(day, a)) work += a.end - Math.max(a.start, now);
    const start = Math.max(a.start, reached);
    if (a.end > start) busy += a.end - start;
    reached = Math.max(reached, a.end);
  }
  return {
    slack,
    juggled,
    work,
    free: Math.max(0, EVENING - now - busy),
    endsAt: reached,
    trips: yours.filter((t) => !online(t) && t.where !== HOME).length,
  };
}
