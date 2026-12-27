import { originOf } from "./parts.ts";
import { forChild } from "./school-run.ts";
import { HOME } from "./types.ts";
import type { Day, Thing } from "./types.ts";
import { isLift } from "./words.ts";

/**
 * A day with a train in it happens in two towns: the way out, what you do there, and the way back.
 * No day says which town a thing is in, so the plan does: whatever lies between the two is at the far end.
 */
type Journey = {
  who: string;
  /** Rides with nothing between them are one leg: the train to the airport, and the flight. */
  legs: Thing[][];
  /** The day begins in the other town: there is only a flight home. */
  startsAway: boolean;
  /** Is this thing in the other town? By key. What is online is in neither. */
  isAway: Map<string, boolean>;
};

/**
 * Somebody in the wrong town for a thing: the ride there is gone, or late, or the thing moved to the wrong side of it.
 * Or a ride for nothing: there was no way out, or there is nothing left to do at the other end.
 */
export type Stray = {
  thing: Thing;
  who: string;
  ride: Thing;
  why: "gone" | "late" | "side" | "pointless" | "empty";
};

const RIDE = /\b(?:flight|fly|flying|plane|train|ferry|boat|coach|eurostar)\b/i,
  BACK = /\b(?:back|home|return)\b/i;
export const isRide = (t: Thing) =>
  (t.place === "airport" || t.place === "station") && RIDE.test(t.title) && !isLift(t.title);
export const isIn = (t: Thing, who: string) => t.doer === who || t.with.includes(who);

/** When this ride was meant to leave. A shock that moves one blocks the time between then and now, at the station. */
function meantFor(day: Day, ride: Thing, who: string): number {
  const wait = day.blocks.find(
    (b) =>
      b.who === who &&
      b.where === ride.where &&
      b.from <= ride.start &&
      b.until >= ride.start &&
      b.from < b.until,
  );
  return !wait ? ride.start : wait.from < ride.start ? wait.from : wait.until;
}

const known = new WeakMap<Day, Journey[]>();
export function journeys(day: Day): Journey[] {
  let found = known.get(day);
  if (!found)
    known.set(
      day,
      (found = day.things.some(isRide)
        ? day.people.filter((p) => p.role !== "desk").flatMap((p) => journeyOf(day, p.key) ?? [])
        : []),
    );
  return found;
}

function journeyOf(day: Day, who: string): Journey | null {
  const planned = (t: Thing) => (isRide(t) ? meantFor(day, t, who) : t.start);
  // Also what is off by now: Noor is still in Porto when lunch with her has to wait.
  const theirs = day.things
    .filter((t) => t.place !== "online" && isIn(t, who))
    .sort((a, b) => planned(a) - planned(b));
  const legs: Thing[][] = [];
  for (const [i, t] of theirs.entries())
    if (isRide(t)) legs.length && isRide(theirs[i - 1]!) ? legs.at(-1)!.push(t) : legs.push([t]);
  if (!legs.length) return null;
  const startsAway = legs[0]!.some((t) => BACK.test(t.title));
  const isAway = new Map<string, boolean>(),
    children = new Set(
      day.people
        .filter((p) => p.role === "child" && !legs.flat().some((t) => isIn(t, p.key)))
        .map((p) => p.key),
    );
  for (const t of theirs) {
    if (isRide(t)) continue;
    const away = startsAway !== (legs.filter(([first]) => planned(first!) <= t.start).length % 2 === 1);
    // A child goes to school where you live, whatever train you are on.
    if (!startsAway && forChild(day, t)) isAway.set(t.key, false);
    // At home, or with a child who did not come along, while you are in another town: the day does not say who is right, so neither do we.
    else if (!away || !(t.where === HOME || t.with.some((key) => children.has(key)))) isAway.set(t.key, away);
  }
  return { who, legs, startsAway, isAway };
}

/** Everybody who is in the wrong town for something, when `before` becomes `after`. */
export function strays(before: Day, after: Day): Stray[] {
  return journeys(before).flatMap(({ who, legs, startsAway, isAway }) => {
    const found: Stray[] = [],
      rides: Thing[] = [];
    /** Where they are after this many legs. */
    const isAwayAfter = (taken: number) => startsAway !== (taken % 2 === 1);
    for (const [i, leg] of legs.entries()) {
      const now = leg.map((was) => after.things.find((t) => t.key === was.key));
      if (!now.every((t) => t?.state === "on" && isIn(t, who))) continue;
      if (isAwayAfter(rides.length) === isAwayAfter(i)) rides.push(now[0]!);
      else found.push({ thing: now[0]!, who, ride: legs[i - 1]![0]!, why: "pointless" });
    }

    const [out] = rides,
      wasThere = (t: Thing) =>
        isAway.get(originOf(t.key)) === true && t.state === "on" && !NOWHERE.has(t.where);
    // Out and back for a meeting that is online now. A flight that goes one way has its own reasons.
    if (
      out &&
      !startsAway &&
      legs.length === 2 &&
      out.start > after.minute &&
      !out.firm.includes("today") &&
      before.things.some(wasThere) &&
      !after.things.some(wasThere)
    )
      found.push({ thing: out, who, ride: legs[1]![0]!, why: "empty" });

    for (const thing of after.things) {
      if (
        thing.state !== "on" ||
        thing.place === "online" ||
        thing.end <= after.minute ||
        isRide(thing) ||
        !isIn(thing, who)
      )
        continue;
      // Still on the train: two things at once, and that is said already.
      if (rides.some((r) => r.start < thing.end && r.end > thing.start)) continue;
      // What you do alone comes home with you. Dinner with Anna in Berlin does not.
      const side = isAway.get(originOf(thing.key)),
        needsAway = side && thing.where === HOME && !thing.with.length ? false : side;
      if (
        needsAway === undefined ||
        needsAway === isAwayAfter(rides.filter((r) => r.start <= thing.start).length)
      )
        continue;
      const gone = legs.find(
        (leg, i) => isAwayAfter(i + 1) === needsAway && !rides.some((r) => r.key === leg[0]!.key),
      )?.[0];
      const late = rides.find((r) => r.start > thing.start);
      found.push({
        thing,
        who,
        ride: gone ?? late ?? rides.at(-1) ?? legs[0]![0]!,
        why: gone ? "gone" : late ? "late" : "side",
      });
    }
    return found;
  });
}
const NOWHERE: ReadonlySet<string> = new Set([HOME, "Online"]);

/** Is this person in the right town to do it instead of whoever does it now? Whoever has nothing else in the day is where you live. */
export function isThere(day: Day, thing: Thing, who: string): boolean {
  const all = journeys(day),
    sideOf = (t: Thing) =>
      t.where === HOME ? false : all.find((j) => j.isAway.has(originOf(t.key)))?.isAway.get(originOf(t.key));
  const needed = all.length ? sideOf(thing) : undefined;
  if (needed === undefined || all.some((j) => j.who === who)) return true;
  const sides = day.things
    .filter((t) => t.key !== thing.key && t.place !== "online" && isIn(t, who))
    .map(sideOf);
  return sides.includes(needed) || (!needed && !sides.includes(true));
}
