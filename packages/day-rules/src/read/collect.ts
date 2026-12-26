// "The car won't be ready until 6." Whatever you leave somewhere or order stays when it was. What is new is that you
// get it back at six.
import { isAhead, wayBetween } from "../problems.ts";
import type { Day, Minute, Shock, Thing } from "../types.ts";
import { FETCHABLE, IS_READY } from "./sounds.ts";
import { placeOf } from "./things.ts";
import { flat } from "./text.ts";

const VEHICLE = /\b(?:car|van|bike|motorbike|scooter|truck)\b/,
  WORKSHOP =
    /\b(?:garage|mechanics?|body ?shop|repairs?|repair ?shop|workshop|service|mot|cleaners?|laund\w+|tailors?|cobblers?|jewell?ers?|framers?|printers?|pharmacy|chemist|opticians?|shop|store)\b/;
const LEAVES = /^(?:drop|take|bring|leave|send|return)\b/,
  ORDERS = /^order\b|\b(?:mot|(?:car|van|bike) (?:service|repair))\b/,
  FETCHES = /^(?:pick(?:ing)? up|pick-?up|collect(?:ing)?|get|fetch|grab)\b|\b(?:pick-?up|collection)$/;
const SUBJECT = new RegExp(
  `\\b(?:(?<own>my|our|your|the) )?(?<what>(?:[a-z'-]+ )?(?:${FETCHABLE}))${IS_READY} `,
);
const QUARTER = 15,
  /** A shop is still open then, and nobody has forgotten the cake. */
  WAITS = 120;

/** Said of what somebody has for you: it is ready, or it is not. */
export const IS_DONE = /\b(?:ready|done|finished|fixed|repaired|mended)\b/i;
export const isFetched = (title: string) => FETCHES.test(flat(title));

/** You leave something there, or have it made. That is over long before it is ready. */
export const isLeft = (title: string): boolean => {
  const low = flat(title);
  if (ORDERS.test(low)) return true;
  if (!LEAVES.test(low)) return false;
  const goal = / (?:at|to|in|into|for|with) (.+)$/.exec(low)?.[1];
  return goal ? WORKSHOP.test(goal) : VEHICLE.test(low);
};
/** What "Drop the car at the garage" is about: the car. */
const objectIn = (title: string) =>
  /^(?:drop off|drop|take|bring|leave|send|return|order) (?:off )?(?:(?:the|my|our|your|a|an|some) )?(.+?)(?: (?:off|at|to|in|into|for|from|with|by)\b.*)?$/.exec(
    flat(title),
  )?.[1] ?? VEHICLE.exec(flat(title))?.[0];

type Fetched = { what: string; own: "the" | "your" };
function whatIn(said: string, left: Thing | undefined): Fetched | null {
  const g = SUBJECT.exec(flat(said))?.groups;
  if (g) {
    const words = g.what!.split(" ");
    // "Says the car", "and the cake": only what it is called.
    const what = /^(?:says?|said|and|but|so|that|now|because|the|my|our|your)$/.test(words[0]!)
      ? words.slice(1).join(" ")
      : g.what!;
    return { what, own: /^(?:my|our|your)$/.test(g.own ?? words[0]!) ? "your" : "the" };
  }
  const what = left && objectIn(left.title);
  return what ? { what, own: "the" } : null;
}
const sharesAWord = (title: string, what: string) => {
  const words = flat(title).split(/[^a-z]+/);
  return what.split(" ").some((word) => word.length > 2 && words.includes(word));
};

/** The errand on their day that gets it back, when they have one. */
export function fetching(day: Day, said: string, left?: Thing): Thing | undefined {
  const what = whatIn(said, left)?.what;
  return what === undefined
    ? undefined
    : day.things.find(
        (one) =>
          one.state === "on" && isAhead(day, one) && isFetched(one.title) && sharesAWord(one.title, what),
      );
}

/** A short errand from when it is ready, as soon as you can be there. Null when nobody can tell what there is to get. */
export function fetchedAt(day: Day, shock: Shock, said: string, ready: Minute, left?: Thing): Thing | null {
  const it = whatIn(said, left);
  if (!it) return null;
  const title = `Pick up ${it.own} ${it.what}`,
    isBack = left && WORKSHOP.test(flat(left.where));
  const where = isBack
    ? { place: left.place, where: left.where }
    : VEHICLE.test(it.what)
      ? { place: "garage" as const, where: "Garage" }
      : /prescription|medic|meds|tablets/.test(it.what)
        ? { place: "shop" as const, where: "Pharmacy" }
        : placeOf(title, undefined, undefined);
  const thing: Thing = {
    ...{ key: `pick-up-${it.what.replace(/[^a-z]+/g, "-")}`, title, ...where },
    ...{ start: ready, end: ready + QUARTER, doer: "you", with: [], weight: 1, firm: ["time"] },
    ...{ light: false, state: "on", stuck: null },
  };
  const start = soonestFree(day, shock, thing);
  return { ...thing, start, end: start + QUARTER };
}

/** When you are free to go, from when it is ready. With no such time soon it is when it is ready, and the day shows the clash. */
export function soonestFree(day: Day, shock: Shock, thing: Thing): Minute {
  const off = new Set([...shock.stuck.map((one) => one.thing), ...(shock.gone ?? [])]);
  const yours = [...day.things, ...shock.add]
    .filter((one) => one.doer === "you" && one.state === "on" && !one.stuck && !off.has(one.key))
    .map((one) => ({ ...one, ...shock.move.findLast((move) => move.thing === one.key) }));
  for (let start = thing.start; start <= thing.start + WAITS; start += QUARTER) {
    const then = { ...thing, start, end: start + QUARTER };
    if (
      yours.every(
        (one) =>
          one.end + wayBetween(day, one, then) <= start || then.end + wayBetween(day, then, one) <= one.start,
      )
    )
      return start;
  }
  return thing.start;
}
