import { isIn, journeys } from "./journey.ts";
import { lengthOfWay } from "./problems.ts";
import { HOME } from "./types.ts";
import type { Block, Day, Minute, Thing } from "./types.ts";

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A block of no minutes says where somebody is right now. Every way they go starts there. */
export const isHere = (day: Day, block: Block) => block.from === day.minute && block.until === day.minute;

const known = new WeakMap<Day, Block | null>();
/**
 * Where you are now: at your last thing, or else at home. Null when the day says so already, and when it can't know:
 * you are on a trip, or had the time to go anywhere since your last thing. The evening before, nobody is on the way yet.
 */
export function whereYouAre(day: Day): Block | null {
  let found = known.get(day);
  if (found === undefined) known.set(day, (found = lookFor(day)));
  return found;
}

function lookFor(day: Day): Block | null {
  const now = day.minute,
    you = day.people.find((p) => p.role === "you")?.key;
  if (you === undefined || now < 0) return null;
  if (day.blocks.some((b) => b.who === you && (isHere(day, b) || (b.from <= now && b.until > now))))
    return null;
  if (journeys(day).some((j) => j.who === you && (j.startsAway || j.legs.flat().some((t) => t.start <= now))))
    return null;
  const begun = day.things.filter(
    (t) => t.state === "on" && t.place !== "online" && t.start <= now && isIn(t, you),
  );
  if (begun.some((t) => t.end > now)) return null;
  const last = begun.reduce<Thing | null>((a, b) => (a && a.end > b.end ? a : b), null),
    where = last?.where ?? HOME,
    isHome = same(where, HOME);
  if (last && !isHome && now - last.end >= day.travel) return null;
  return {
    key: "here-you",
    who: you,
    from: now,
    until: now,
    where,
    why: `You are ${isHome ? "at home" : `at ${where}`}.`,
  };
}

/**
 * The first minute this person can be at the place of a thing. When the day has you there sooner than that, you may be on your way or at the door.
 * Everybody else can be there any minute, because nobody knows where they are.
 */
export function soonest(day: Day, thing: Thing, who: string | null): Minute {
  const { place, where } = thing;
  const here = whereYouAre(day);
  if (!here || here.who !== who || place === "online" || same(where, here.where!)) return -Infinity;
  const there = day.things.filter(
    (t) => t.place !== "online" && t.end > day.minute && isIn(t, who) && same(t.where, where),
  );
  return Math.min(day.minute + lengthOfWay(day, thing), ...there.map((t) => t.start));
}
