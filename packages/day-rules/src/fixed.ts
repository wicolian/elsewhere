import { isForAnimal } from "./animals.ts";
import { isCrowd } from "./crowd.ts";
import { holds } from "./due.ts";
import { isThere } from "./journey.ts";
import { isDeskWork, kindOf } from "./kinds.ts";
import { literal } from "./literal.ts";
import { forChild } from "./school-run.ts";
import { HOME } from "./types.ts";
import type { Day, Firm, Person, Thing } from "./types.ts";
import { mayWait } from "./wishes/wait.ts";
import { byTitle, childIn, isAction, isErrand, isLift, personOf } from "./words.ts";

/**
 * What nobody can change about a thing: what the day says, and what everybody knows from its name.
 * Whoever wrote the day down may have forgotten that Dad can't sit in the dentist's chair for you.
 */
export function isFixed(day: Day, thing: Thing, what: Firm): boolean {
  if (day.friend) return thing.firm.includes(what);
  // They said themselves that it can wait, and they know best.
  if (what === "today" && mayWait(day, thing)) return false;
  // Somebody has read the whole day and knows who could do it. That is more than its name tells.
  if (what === "who" && thing.can?.length) return false;
  if (thing.firm.includes(what)) return true;
  if (what === "today" && !thing.due?.shuts && holds(day, thing)) return true;
  if (what === "who") return isYours(day, thing);
  // Nobody is left to bring or fetch. That is no plan of yours, that is what happened.
  if (what === "today" && thing.state === "off" && thing.stuck !== null) return false;
  // Trains, exams, the dentist and whoever plans the shifts all have a clock and a door of their own.
  if (kindOf(thing.title)?.firm.includes(what)) return true;
  if (what === "time" && TIMETABLE.test(thing.title)) return true;
  if ((what === "time" || what === "place") && (goesOnWithoutYou(thing) || isByHand(thing))) return true;
  // And so has the school. A child is waiting there.
  const child = forChild(day, thing);
  return what === "time"
    ? child !== null || isArrival(thing)
    : child === "run" || (what === "today" && child === "minding");
}

/** Nobody bakes, nurses or waits at tables from their kitchen. The team meeting there is another matter. */
const byHand = byTitle(
  (said) =>
    /^(?:work(?!(?:ing)? (?:dinner|lunch|breakfast|drinks?|party|do|meeting|calls?|trip|stuff)\b)|working|shift|\S+ shift|work shift)\b/i.test(
      said,
    ) &&
    /\b(?:shift|bak\w+|caf[eé]|shop|store|market|restaurant|kitchen|bar|pub|warehouse|factory|hospital|clinic|surgery|ward|farm|site|garage|salon|hotel|kennels?|nursery|school|depot|studio|stall|lab)\b/i.test(
      said,
    ),
);
export const isByHand = ({ title, where }: Pick<Thing, "title" | "where">) => byHand(`${title} ${where}`);
/** A yoga class starts when it starts, and the others are there. Yoga alone can wait. */
const TIMETABLE = /\b(?:class(?:es)?|lessons?|course|tournament|game)\b/i;

const EVENT =
  "(?:party|birthday|reception|wedding|funeral|christening|ceremony|graduation|concert|gig|recital|show|opera|school play|sports day|match)";
const IS_EVENT = new RegExp(`\\b${EVENT}(?=$| (?:at|in|on|with|and|by|to|from|of)\\b)`, "i"),
  IS_NEAR_ONE = new RegExp(`\\b(?:about|for|before|after|of)\\b.*\\b${EVENT}\\b`, "i");
/** Somebody else's event, with other guests. You are there or you miss it, but nobody moves a wedding for you. Snacks for the party are up to you. */
const isEvent = byTitle((said) => {
  const title = said.replace(/^(?:go(?:ing)? to|attend|watch|see) /i, "");
  return IS_EVENT.test(title) && !IS_NEAR_ONE.test(title) && !isAction(title);
});
export const goesOnWithoutYou = ({ title }: Pick<Thing, "title">) => isEvent(title);

/** Whoever gets off a train is there when the train is. */
const isArrival = (thing: Thing) =>
  (thing.place === "station" || thing.place === "airport") && isLift(thing.title) && thing.with.length > 0;

const MEETS = /^(?:pick up|fetch|collect|meet|get) (?:my |your )?/i;
/** Whoever is picked up at the airport at ten is on a plane until then, and picks up nobody else. */
const isOnTheirWay = (day: Day, thing: Thing, who: string) => {
  const name = (personOf(day, who)?.name ?? "").toLowerCase().replace(/^(?:my|your) /, "");
  // "Pick up Sam with Dad": Dad comes along, and Sam is on the train.
  const isMet = ({ title }: Thing) =>
    MEETS.test(title) && title.replace(MEETS, "").toLowerCase().startsWith(name);
  return day.things.some(
    (one) => one.with.includes(who) && thing.start < one.end && isArrival(one) && isMet(one),
  );
};

/** Only a colleague can do it for you. Your dad does not give your pitch, and he can't run your cafe. */
export const isJob = (thing: Thing) => kindOf(thing.title)?.job ?? false;
/** At work, part of a job, or with somebody from work. */
export const isWork = (day: Day, thing: Thing) =>
  thing.place === "work" ||
  isJob(thing) ||
  day.people.some(
    (p) => p.side === "work" && p.role !== "you" && (thing.doer === p.key || thing.with.includes(p.key)),
  );

/** The nurse's insulin for Mr Okafor. Her mum does not give it to him. */
const isForWork = (day: Day, thing: Thing) =>
  thing.doer === "you" &&
  thing.with.length > 0 &&
  thing.with.every((key) => {
    const one = personOf(day, key);
    return one?.side === "work" && one.role !== "child";
  });

const BRINGS = /^(?:take|bring|drive|get) .+ to /i;
/** When your brother drives Dad to his dialysis, you can do that for him. Whoever drives sits outside. Lunch with Dad is another matter. */
const isBrought = (day: Day, { title, place, doer, with: along }: Thing) =>
  doer !== "you" &&
  (place === "clinic" || place === "station" || place === "airport") &&
  BRINGS.test(title) &&
  day.people.some(({ key, role }) => role === "adult" && along.includes(key));

/** "Mum's cardiologist": she needs somebody with her, and that can be your brother. */
const isTheirClinic = (day: Day, thing: Thing) =>
  thing.place === "clinic" &&
  day.people.some(
    (p) => p.role === "adult" && p.helps === false && thing.with.includes(p.key) && isNamedIn(thing, p),
  );

/** Your haircut is yours alone, and so is a coffee with a friend. But any grown-up can take Leo to the dentist. */
const isYours = (day: Day, thing: Thing) =>
  !isTheirClinic(day, thing) &&
  !childIn(day, thing) &&
  !isBrought(day, thing) &&
  !forChild(day, thing) &&
  !isErrand(thing.title) &&
  !isForAnimal(thing.title) &&
  ((kindOf(thing.title)?.firm.includes("who") ?? false) ||
    day.people.some((p) => p.role === "adult" && thing.with.includes(p.key) && isNamedIn(thing, p)));

const named = new Map<string, boolean>();
/** Is it about this person? */
export function isNamedIn({ title }: Thing, { name }: Person): boolean {
  const key = `${name}\n${title}`;
  let answer = named.get(key);
  if (answer === undefined) {
    // "Pick up Leo with Dad" is about Leo. Dad only comes along, so he can go alone.
    const about = isErrand(title) ? title.replace(/\swith\s.+$/i, "") : title;
    named.set(
      key,
      (answer = new RegExp(`(?<![\\p{L}\\p{N}])${literal(name)}(?![\\p{L}\\p{N}])`, "iu").test(about)),
    );
  }
  return answer;
}

const isCare = byTitle((title) =>
  /^(?:give|visit|check on|look after|wash|bathe|dress|feed|treat|examine)\b|\b(?:insulin|injection|medicine|medication|meds|jab)\b/i.test(
    title,
  ),
);
/** The nurse gives Mr Okafor his insulin. He does none of her visits. */
const isCaredFor = (day: Day, person: Person) =>
  person.role === "adult" &&
  person.side === "work" &&
  day.things.some((one) => one.with.includes(person.key) && isCare(one.title) && isNamedIn(one, person));

/** Can this person do it instead of whoever does it now? Priya can't do your call with Priya, and Sam can't pick up Sam. */
/** Dad is on that train himself. */
const PARENTS = /\bparents(?! evening)\b(?!['\u2019])/i,
  A_PARENT = /^(?:my |your )?(?:mum|mom|mother|dad|father)$/i;
export function canTake(day: Day, thing: Thing, who: string): boolean {
  const person = personOf(day, who);
  if ((person?.role !== "adult" && person?.role !== "you") || isCrowd(person)) return false;
  if (person.helps === false || isCaredFor(day, person)) return false;
  if (thing.cannot?.includes(who)) return false;
  if (day.friend) return !isFixed(day, thing, "who") || thing.can?.includes(who) === true;
  if (thing.can?.includes(who)) return isThere(day, thing, who) && !isOnTheirWay(day, thing, who);
  return (
    !isFixed(day, thing, "who") &&
    (person.role === "you" ||
      (!isNamedIn(thing, person) &&
        !(PARENTS.test(thing.title) && A_PARENT.test(person.name)) &&
        isOnTheirSide(day, thing, person) &&
        isThere(day, thing, who) &&
        !isOnTheirWay(day, thing, who) &&
        !(person.met && aboutChild(day, thing))))
  );
}
/** A child is brought, fetched, looked after or taken along. */
export const aboutChild = (day: Day, thing: Thing) =>
  forChild(day, thing) !== null || childIn(day, thing) !== undefined;

/** Nobody sends a colleague to fetch their child or to wait for the plumber, or their dad to the stand-up. */
export const isOnTheirSide = (day: Day, thing: Thing, { side }: Person): boolean => {
  if (side === "home") return !isJob(thing) && !isForWork(day, thing);
  if (thing.where === HOME && !isDeskWork(thing.title)) return false;
  return (
    thing.place === "work" || isJob(thing) || !(thing.light || isErrand(thing.title) || childIn(day, thing))
  );
};
