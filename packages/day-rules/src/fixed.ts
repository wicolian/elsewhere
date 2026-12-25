import { kindOf } from "./kinds.ts";
import { literal } from "./literal.ts";
import type { Day, Firm, Person, Thing } from "./types.ts";
import { childIn, isErrand, isLift, personOf } from "./words.ts";

/**
 * What nobody can change about a thing: what the day says, and what everybody knows from its name.
 * Whoever wrote the day down may have forgotten that Dad can't sit in the dentist's chair for you.
 */
export const isFixed = (day: Day, thing: Thing, what: Firm): boolean =>
  thing.firm.includes(what) || (what === "who" ? isYours(day, thing) : what === "time" && isArrival(thing));

/** Whoever gets off a train is there when the train is. */
const isArrival = (thing: Thing) => (thing.place === "station" || thing.place === "airport") && isLift(thing.title) && thing.with.length > 0;

/** Only a colleague can do it for you. Your dad may open the shop for once, but he does not give your pitch. */
const isJob = (thing: Thing) => kindOf(thing.title)?.job ?? false;
/** At work, part of a job, or with somebody from work. */
export const isWork = (day: Day, thing: Thing) =>
  thing.place === "work" || isJob(thing) || day.people.some((p) => p.side === "work" && p.role !== "you" && (thing.doer === p.key || thing.with.includes(p.key)));

/** Your haircut is yours alone, and so is a coffee with a friend. But any grown-up can take Leo to the dentist. */
const isYours = (day: Day, thing: Thing) =>
  !childIn(day, thing) && !isErrand(thing.title) && ((kindOf(thing.title)?.own ?? false) || day.people.some((p) => p.role === "adult" && thing.with.includes(p.key) && isNamedIn(thing, p)));

const named = new Map<string, boolean>();
/** Is it about this person? */
export function isNamedIn({ title }: Thing, { name }: Person): boolean {
  const key = `${name}\n${title}`;
  let answer = named.get(key);
  if (answer === undefined) {
    // "Pick up Leo with Dad" is about Leo. Dad only comes along, so he can go alone.
    const about = isErrand(title) ? title.replace(/\swith\s.+$/i, "") : title;
    named.set(key, (answer = new RegExp(`(?<![\\p{L}\\p{N}])${literal(name)}(?![\\p{L}\\p{N}])`, "iu").test(about)));
  }
  return answer;
}

/** Can this person do it instead of whoever does it now? Priya can't do your call with Priya, and Sam can't pick up Sam. */
export function canTake(day: Day, thing: Thing, who: string): boolean {
  const person = personOf(day, who);
  if (person?.role !== "adult" && person?.role !== "you") return false;
  return !isFixed(day, thing, "who") && (person.role === "you" || (!isNamedIn(thing, person) && isOnTheirSide(day, thing, person)));
}

/** Nobody sends a colleague to fetch their child or to wait for the plumber, or their dad to the stand-up. */
export const isOnTheirSide = (day: Day, thing: Thing, { side }: Person): boolean => {
  if (side === "home") return !isJob(thing);
  return thing.place === "online" || thing.place === "work" || isJob(thing) || !(thing.light || isErrand(thing.title) || childIn(day, thing));
};
