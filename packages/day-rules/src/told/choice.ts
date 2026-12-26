import { holds, isDoneBy, latestStart } from "../due.ts";
import { canTake, isFixed } from "../fixed.ts";
import { soonest } from "../here.ts";
import { canGoOnline } from "../levers.ts";
import { travelBetween, troubles } from "../problems.ts";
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

/** The first thing about this day that nobody can solve for you. Null when there is a way, or when it is worth looking for one. */
export function choiceIn(day: Day): Choice | null {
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
const told = (thing: Thing) =>
  doThing(thing)
    ? `you have to ${doThing(thing)} at ${clock(thing.start)}`
    : `${nameThing(thing)} ${agree(thing, "is")} at ${clock(thing.start)}`;
