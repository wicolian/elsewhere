import { problems } from "../problems.ts";
import { applyShock } from "../shock.ts";
import type { Day, Minute, Shock, Thing } from "../types.ts";
import { list, nameThing } from "../words.ts";

/** What one trouble does to the day, by itself. */
export type Hurt = {
  /** False: they said it, and no plan can do anything about it. */
  acts: boolean;
  /** The keys of the things and the people it says something about. */
  hits: string[];
  /** The things that can't stay as they are, by name. */
  breaks: string[];
  /** What has to be done now and was not on the day. */
  adds: string[];
  /** How long every way takes now. */
  way: Minute | null;
  /** They did not say how long, so nobody knows what the ways come to. */
  isWayGuessed?: true;
  /** Somebody comes to mend it, and that is a stop of the day. So nobody asks what it changes. */
  comes?: true;
  /** The car is gone, and there is a bus. */
  isByBus?: true;
};

/**
 * `isWayGuessed`: how long every way takes is a guess of ours. Somebody else may guess less, so what is only hit when we are
 * right is not said to be.
 */
export function hurtBy(day: Day, shock: Shock | null, isWayGuessed = false): Hurt {
  if (!shock) return { acts: false, hits: [], breaks: [], adds: [], way: null };
  const had = new Set(problems(day).map(({ says }) => says)),
    after = applyShock(day, shock);
  const hit = new Set([
    ...shock.stuck.map(({ thing }) => thing),
    ...shock.move.map(({ thing }) => thing),
    ...problems(after)
      .filter(({ kind, says }) => !had.has(says) && !(isWayGuessed && kind === "travel"))
      .flatMap(({ things }) => things),
  ]);
  return {
    acts: true,
    hits: [...keysIn(shock)],
    breaks: [...new Set(day.things.filter(({ key }) => hit.has(key)).map(nameThing))],
    adds: shock.add.map(({ title }) => title),
    way: shock.travel,
    ...(isWayGuessed ? { isWayGuessed: true as const } : {}),
    ...(shock.rides?.length && !shock.stuck.length ? { isByBus: true as const } : {}),
  };
}

/** The same for what broke and brings somebody to the door: whatever does not fit next to the visit. */
export function hurtByVisit(day: Day, visit: Thing): Hurt {
  const had = new Set(
      problems({ ...day, things: day.things.filter((one) => one !== visit) }).map(({ says }) => says),
    ),
    hit = new Set(problems(day).flatMap(({ things, says }) => (had.has(says) ? [] : things)));
  return {
    acts: true,
    hits: [visit.key],
    breaks: [...new Set(day.things.filter((one) => one !== visit && hit.has(one.key)).map(nameThing))],
    adds: [visit.title],
    way: null,
    comes: true,
  };
}

const keysIn = ({ stuck, move, blocks }: Shock) =>
  new Set([...[...stuck, ...move].map(({ thing }) => thing), ...blocks.map(({ who }) => who)]);

/**
 * Whether a trouble is in what the day makes of the news. Whoever read that has words of their own for it, so it counts when
 * the same thing, the same person or every way is different now.
 */
export const isInNews = ({ acts, hits, way, comes }: Hurt, shock: Shock | null): boolean =>
  acts &&
  shock !== null &&
  (comes === true ||
    hits.some((key) => keysIn(shock).has(key)) ||
    (way !== null && (shock.travel !== null || !!shock.rides?.length)));

/** The same in one short line. Only for a day with something in it: before that, nobody can say what it does. */
export function sayHurt({ acts, breaks, adds, way, isWayGuessed, isByBus }: Hurt): string {
  if (!acts) return "Heard, but it moves nothing on your day";
  if (breaks.length)
    return `Hits ${breaks.length > 3 ? `${breaks.slice(0, 2).join(", ")} and ${breaks.length - 2} more` : list(breaks)}`;
  if (adds.length)
    return `New today: ${list(adds.map((title) => title.charAt(0).toLowerCase() + title.slice(1)))}`;
  if (isByBus) return "You need a bus, a taxi or a lift";
  if (way === null) return "Your day still works";
  return isWayGuessed ? "Every way takes longer now" : `Every way takes ${way} minutes now`;
}
