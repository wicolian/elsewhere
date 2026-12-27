import { FEW_STEPS, givenUp, rescue } from "../plan/rescue.ts";
import { isDoneBy } from "../due.ts";
import { isFixed } from "../fixed.ts";
import { problems } from "../problems.ts";
import { read } from "../read/read.ts";
import type { Day, Thing } from "../types.ts";
import { loose } from "./account.ts";
import { goesWith } from "./choice.ts";
import { clock, doThing, inside, list, nameThing } from "../words.ts";

/** What stands between this day and a plan, and what would open it. */
export type Opening = {
  /** the keys of what nobody can do as the day is */
  things: string[];
  /** why not, in a sentence */
  why: string;
  /** With one more pair of hands there is a way. We have tried it. */
  friend: boolean;
  /** Somebody has to do it all the same, like fetching a child. Then it is yours to arrange, and not left undone. */
  must: boolean;
  /** what you have to be asked */
  asks: string;
};

/** The day with one more pair of hands: "a friend can help". */
export const withFriend = (day: Day): Day => read("A friend can help", { minute: day.minute, day }).day;

/**
 * No plan saves the whole day. Then this is what is in the way, the fewest things that everything else works without, and the one
 * question that helps. Null when everything can be done.
 */
export function openingOf(day: Day): Opening | null {
  const keys = givenUp(day);
  const things = day.things.filter(({ key }) => keys.has(key));
  if (!things.length) return null;
  const why = problems(day).find((one) => one.things.some((key) => keys.has(key)))?.says ?? "";
  const helped = rescue(withFriend(day), undefined, FEW_STEPS),
    friend = !!helped;
  // You stay at work, and the friend lets the dog out.
  const isTheirs = ({ key }: Thing) =>
    helped?.things.some((one) => one.key === key && !day.people.some((who) => who.key === one.doer));
  const theirs = things.filter(isTheirs);
  const must =
    things.some(isCare) ||
    keys.size !== leaveOut(day, [...keys]).things.filter(({ key }) => keys.has(key)).length;
  return {
    must,
    things: things.map(({ key }) => key),
    why,
    friend,
    asks: friend
      ? whoCould(day, theirs.length ? theirs : things)
      : must || things.some(({ stuck }) => stuck)
        ? whatAbout(things)
        : planWithout(things),
  };
}

/**
 * The day without these. What may stay undone stays undone. What somebody has to do all the same is no part of the plan any
 * more: they said that they see to it themselves.
 */
export function leaveOut(day: Day, given: readonly string[]): Day {
  const keys = given.flatMap((key) => goesWith(day, key));
  const things = day.things.map((one) =>
    keys.includes(one.key) && one.state === "on" ? { ...loose(one), state: "off" as const } : one,
  );
  const open = new Set(
    problems({ ...day, things }).flatMap((one) => (one.kind === "nobody" ? one.things : [])),
  );
  return { ...day, things: things.filter(({ key }) => !(keys.includes(key) && open.has(key))) };
}

function whoCould(day: Day, given: Thing[]): string {
  // Nobody tunes the piano for you. Somebody else can be with the baby meanwhile.
  const others = given.filter((one) => !isFixed(day, one, "who")),
    things = others.length ? others : given;
  if (things.length > 2) return "Who could help you today?";
  const all = things.map((one) => {
    const patient =
      one.place === "clinic" && day.people.find((who) => who.helps === false && one.with.includes(who.key));
    const does =
      doThing(one) ?? (patient ? `go with ${inside(patient.name)}` : `take over ${nameThing(one)}`);
    if (isDoneBy(one)) return `${does} by ${clock(one.due!.by)}`;
    return isFixed(day, one, "time") ? `${does} at ${clock(one.start)}` : does;
  });
  return `Who could ${list(all)}?`;
}
/** Nobody leaves out the dialysis. */
const isCare = ({ place, title }: Thing) =>
  place === "clinic" || /\b(?:pills?|medicines?|medication|insulin|injections?|feed)\b/i.test(title);
const whatAbout = (things: Thing[]) => `What do you want to do about ${list(things.map(nameThing))}?`;
const planWithout = (things: Thing[]) => `Shall I plan the day without ${list(things.map(nameThing))}?`;
