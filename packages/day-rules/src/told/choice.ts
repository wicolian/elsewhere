import { holds, isDoneBy, latestStart } from "../due.ts";
import { canTake, isFixed } from "../fixed.ts";
import { soonest } from "../here.ts";
import { canGoOnline } from "../levers.ts";
import { fitsBlock, travelBetween, troubles } from "../problems.ts";
import { forChild } from "../school-run.ts";
import type { Day, Thing } from "../types.ts";
import { agree, clock, doThing, nameThing, noStop, upper } from "../words.ts";
import { nobodyMoves } from "./nobody-moves.ts";

/** Why no plan can save this day, and what you can choose between. */
export type Choice = { says: string; things: string[] };

/** It has to be then, there, and you. There is no lever for that. */
const isRock = (day: Day, thing: Thing) =>
  thing.doer === "you" &&
  isFixed(day, thing, "time") &&
  isFixed(day, thing, "today") &&
  !canGoOnline(day, thing) &&
  day.people.every(({ key }) => key === "you" || !canTake(day, thing, key));

/** Nobody moves a surgery, but they have not said so themselves. We ask, and do not claim to know. */
const mayMove = (thing: Thing) => nobodyMoves(thing.title) && !thing.sure;

/** Nobody says that a day is lost when all it needs is a neighbour. */
const SOMEBODY = /^(?:look after|sit with|stay with|be with|mind|watch|babysit)\b/i;

/** Whoever had it can't, and it is minutes from now: the only one who could step in is you, and you are too far away. */
const isTooLate = (day: Day, thing: Thing) =>
  thing.doer !== "you" &&
  isFixed(day, thing, "time") &&
  isFixed(day, thing, "today") &&
  thing.start < soonest(day, thing, "you") &&
  day.people.every(({ key }) => key === "you" || key === thing.doer || !canTake(day, thing, key));

const onlyYou = (day: Day, thing: Thing) =>
  thing.doer === "you" && day.people.every(({ key }) => key === "you" || !canTake(day, thing, key));
/** Before your shift there is no time for the form, and when it ends the form is late. */
function isTooLongFor(day: Day, long: Thing, form: Thing): boolean {
  const way = travelBetween(day, long, form),
    minutes = form.end - form.start;
  return (
    onlyYou(day, long) &&
    onlyYou(day, form) &&
    isFixed(day, long, "time") &&
    isFixed(day, long, "today") &&
    isDoneBy(form) &&
    holds(day, form) &&
    long.start - way - minutes < day.minute &&
    long.end + way > latestStart(day, form)
  );
}

/**
 * A funeral in one town and a wedding in another, too far apart for both. It is the two of them that you choose between, and
 * not the hair and the cup of tea that go with them. Null when you can be at both.
 */
export function townsIn(day: Day): [Thing, Thing] | null {
  const pairs = troubles(day, day).flatMap(({ kind, who, things: [a, b] }) =>
    (kind === "clash" || kind === "travel") &&
    who === "you" &&
    a?.far &&
    b?.far &&
    a.far.town !== b.far.town &&
    isRock(day, a) &&
    isRock(day, b)
      ? [[a, b] as [Thing, Thing]]
      : [],
  );
  const weight = (pair: Thing[]) => pair.filter(({ title }) => nobodyMoves(title)).length;
  return pairs.toSorted((a, b) => weight(b) - weight(a))[0] ?? null;
}
/** Whoever does not go to the wedding is not there for the hair and the dinner either. */
export function goesWith(day: Day, key: string): string[] {
  const one = townsIn(day)?.find((thing) => thing.key === key);
  return one
    ? day.things
        .filter(({ doer, far, state }) => doer === "you" && state === "on" && far?.town === one.far!.town)
        .map((other) => other.key)
    : [key];
}

/** The first thing about this day that nobody can solve for you. Null when there is a way, or when it is worth looking for one. */
export function choiceIn(day: Day): Choice | null {
  const towns = townsIn(day);
  if (towns) {
    const [a, b] = towns;
    return {
      says: `Nobody can be at both today. ${upper(inTown(a))}, and ${inTown(b)}. That is ${howFar(a.far!.minutes)} apart. You have to choose.`,
      things: [a.key, b.key],
    };
  }
  for (const { kind, things, who, block } of troubles(day, day)) {
    const [a, b] = things;
    if (kind === "blocked" && block && a?.doer === who && isTooLate(day, a))
      return {
        says: `This day can't be saved as it is. ${upper(noStop(block.why))}, and nobody else can ${doThing(a) ?? `be at ${nameThing(a)}`} by ${clock(a.start)}: it is ${clock(day.minute)} now, and it takes ${day.travel} minutes to get there.`,
        things: [a.key],
      };
    const [long, form] =
      a && b ? (isTooLongFor(day, a, b) ? [a, b] : isTooLongFor(day, b, a) ? [b, a] : []) : [];
    if (long && form)
      return {
        says: `This day can't be saved as it is. ${upper(nameThing(long))} ${agree(long, "goes")} on until ${clock(long.end)}, and ${doThing(form) ? `you have to ${doThing(form)}` : `${nameThing(form)} ${agree(form, "has")} to be done`} by ${clock(form.due!.by)}. Nobody can do either of them for you.`,
        things: [long.key, form.key],
      };
    if (who !== "you" || !a || !things.every((one) => isRock(day, one))) continue;
    const care = b && [a, b].find((one) => SOMEBODY.test(one.title) && !isFixed(day, one, "who"));
    if (care && (kind === "clash" || kind === "travel"))
      return {
        says: `You can't be in two places at once: ${told(a)}, and ${told(b!)}. Who else could ${doThing(care)} from ${clock(care.start)} to ${clock(care.end)}?`,
        things: [a.key, b!.key],
      };
    if (b && (kind === "clash" || kind === "travel"))
      return {
        says: `This day can't be saved as it is. You can't be in two places at once: ${told(a)}, and ${told(b)}. Neither of them ${things.some(mayMove) ? "usually moves" : "can move"}, and nobody can go for you.`,
        things: [a.key, b.key],
      };
    if (kind === "blocked" && block)
      return {
        says: `This day can't be saved as it is. ${upper(noStop(block.why))}, and ${nameThing(a)} can't move.`,
        things: [a.key],
      };
  }
  return null;
}
const inTown = (thing: Thing) =>
  `${nameThing(thing)} ${agree(thing, "is")} in ${thing.far!.town} at ${clock(thing.start)}`;
const howFar = (minutes: number) => {
  const hours = Math.round(minutes / 30) / 2;
  return hours < 2 ? `${minutes} minutes` : `${hours} hours`;
};
const told = (thing: Thing) =>
  doThing(thing)
    ? `you have to ${doThing(thing)} at ${clock(thing.start)}`
    : `${nameThing(thing)} ${agree(thing, "is")} at ${clock(thing.start)}`;

/** Shorter than this and there is nothing left to go to. */
const WORTH_GOING = 15;
/**
 * The day in which you go anyway and get there late: the hearing has begun, and you are at the rest of it. Null when you can't
 * be there before it is over, or when a train or a child would not have waited.
 */
export function arriveLate(day: Day, key: string): Day | null {
  const thing = day.things.find((one) => one.key === key);
  if (!thing || thing.state !== "on" || thing.doer !== "you" || forChild(day, thing)) return null;
  if (thing.place === "station" || thing.place === "airport" || isDoneBy(thing)) return null;
  const start = Math.max(
    0,
    ...day.blocks
      .filter((b) => b.who === "you" && b.from < thing.end && b.until > thing.start && !fitsBlock(thing, b))
      .map(({ until }) => until),
  );
  if (start <= thing.start || thing.end - start < WORTH_GOING) return null;
  const late = { ...day, things: day.things.map((one) => (one === thing ? { ...thing, start } : one)) };
  return troubles(late, late).some(({ things }) => things.some((one) => one.key === key)) ? null : late;
}
