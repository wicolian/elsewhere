import { canTake, isFixed } from "../fixed.ts";
import { canGoOnline } from "../levers.ts";
import { troubles } from "../problems.ts";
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

/** The first thing about this day that nobody can solve for you. Null when there is a way, or when it is worth looking for one. */
export function choiceIn(day: Day): Choice | null {
  for (const { kind, things, who, block } of troubles(day, day)) {
    const [a, b] = things;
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
