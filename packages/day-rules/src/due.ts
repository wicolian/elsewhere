// "The report for Vilma by 4". Four is what they said, and when it begins is only our idea. So the deadline is what holds,
// and the deadline is what Vilma hears about.
import { originOf } from "./parts.ts";
import type { Day, Minute, Thing } from "./types.ts";
import { mayWait } from "./wishes/wait.ts";
import { clock } from "./words.ts";

type Timed = Pick<Thing, "start" | "end" | "due">;
/** The hour of it that the deadline is about. */
export const readyAt = ({ start, end, due }: Timed): Minute => (due?.begins ? start : end);
export const isLate = (thing: Timed): boolean => thing.due !== undefined && readyAt(thing) > thing.due.by;

/** They said by when it has to be over, and not when they have to be there. */
export const isDoneBy = ({ due }: Pick<Thing, "due">): boolean => due !== undefined && !due.begins;

/** "due 5 pm": the hour they said, and not the one at which we would begin. Null for everything that has an hour of its own. */
export const dueOf = (thing: Pick<Thing, "due">): string | null =>
  isDoneBy(thing) ? `due ${clock(thing.due!.by)}` : null;

/** Whoever only waits for it is not there while somebody does it. */
export const isWaitingFor = ({ due }: Pick<Thing, "due">, who: string | null): boolean =>
  who !== null && due?.to === who;

/** Whoever waits for it can be asked for more time, once. */
export function canAskForTime(day: Day, thing: Thing): boolean {
  const who = day.people.find(({ key }) => isWaitingFor(thing, key));
  return (
    who !== undefined &&
    who.role !== "child" &&
    !who.saidNo &&
    !who.unasked &&
    !day.blocks.some(
      (one) => one.who === who.key && one.about !== undefined && originOf(one.about) === originOf(thing.key),
    )
  );
}

/** Nothing may pass it: they said by when, there is nobody to ask, and they did not say that it can wait. */
export const holds = (day: Day, thing: Thing): boolean =>
  thing.due !== undefined && !mayWait(day, thing) && !canAskForTime(day, thing);
/** It can only go past that hour when whoever waits for it is asked. So nobody simply drops it. */
export const isPromised = (day: Day, thing: Thing): boolean =>
  thing.due !== undefined && !mayWait(day, thing);

export const latestStart = (day: Day, thing: Thing): Minute =>
  holds(day, thing) ? thing.due!.by - (thing.due!.begins ? 0 : thing.end - thing.start) : Infinity;

/** By when they expect it now. After a yes that is later than it was. */
export const expectedBy = (thing: Thing): Minute =>
  Math.max(thing.due!.by, thing.state === "on" ? readyAt(thing) : 0);
/** Whoever waits for it has to agree to this. */
export const needsMoreTime = (was: Thing, now: Thing): boolean =>
  was.due !== undefined && isLate(now) && readyAt(now) > expectedBy(was);

/** Somebody else agreed to the hour at which it begins, or could have. */
export const isStartAgreed = ({ ours, due }: Thing): boolean => !ours && (!due || due.begins === true);
