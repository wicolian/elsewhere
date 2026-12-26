// What somebody says to one planner counts for its plan from then on, and for all eight once they have kept that plan. Until
// then it waits on the planner's own row, because a plan that nobody keeps has nothing to say about the day.
import { originOf, sayWish, unkept, wishesIn, withoutWish, withWishes } from "day-rules";
import type { Day, Firm, Thing, Wanted, Wish } from "day-rules";
import { WISHES } from "../sizes";
import { SO } from "./job";
import type { Began, Did } from "./job";
import { hourIn, plainly, split, thingsIn } from "./plain";
import { doerIn, handIn, leftOut, whomIn } from "./whom";

/** `gone`: wishes of the day, by key, that do not count for this plan, because they have said something else since. */
export type Heard = { wishes: Wish[]; gone: string[] };
const NOTHING: Heard = { wishes: [], gone: [] };

type Stay = Extract<Wish, { kind: "keep" }>;
const isStay = (wish: Wish): wish is Stay => wish.kind === "keep";
const without = (day: Day, keys: string[]): Day => keys.reduce(withoutWish, day);
const aboutThing = (key: string) => `wish-${originOf(key)}`,
  aboutPerson = (who: string) => `wish-not-${who}`;

/** The day before any plan, with what they asked of this one. What stays as this plan has it is nothing that day can know. */
export const asAsked = (real: Day, { wishes, gone } = NOTHING): Day =>
  withWishes(
    without(real, gone),
    wishes.filter((one) => !isStay(one)),
  );
/** The day in this plan, and what they want to stay as it is there. null: nothing. */
export function asHeld({ wishes: _, ...now }: Day, { wishes } = NOTHING): Day | null {
  const stays = wishes.filter(isStay);
  return stays.length ? withWishes(now, stays) : null;
}
/** For the rules, when they have to mend a plan. One that is made again from the start is not at those hours yet. */
export const toKeep = (day: Day, heard: Heard | undefined, isAfresh: boolean): Day =>
  withWishes(asAsked(day, heard), isAfresh ? [] : (heard?.wishes.filter(isStay) ?? []));

/** Their newest word counts: whoever asks Dad for something does not want him left alone any more. */
export function overruled(now: Day, text: string): string[] {
  const { wants } = split(text);
  if (!wants) return [];
  const [thing, ...more] = new Set(thingsIn(now, wants).map(({ key }) => aboutThing(key))),
    whom = whomIn(now, wants),
    who = doerIn(now, wants);
  return [
    ...(thing && !more.length ? [thing] : []),
    ...[...(who ? [who] : []), ...(whom?.also ?? []), ...(whom?.only ?? [])].map(aboutPerson),
  ];
}
/** The same for something they tapped. */
export const overruledBy = (pulls: { args: Record<string, unknown> }[]): string[] =>
  pulls.flatMap(({ args: { thing, to } }) => [
    ...(typeof thing === "string" ? [aboutThing(thing)] : []),
    ...(typeof to === "string" ? [aboutPerson(to)] : []),
  ]);
export const less = ({ wishes, gone } = NOTHING, keys: string[]): Heard => ({
  wishes: wishes.filter(({ key }) => !keys.includes(key)),
  gone: [...new Set([...gone, ...keys])],
});

/** What they ask of the plan as a whole, and what is to stay or may wait. */
export function askedIn({ real, now }: Pick<Began, "real" | "now">, text: string): Wanted[] {
  const { wants } = split(text),
    whom = wants ? whomIn(now, wants) : null;
  if (!wants) return [];
  const spared = whom ? leftOut(now, whom).map((who) => ({ kind: "spare" as const, who })) : [];
  return [...spared, ...wishesIn(real, wants).wishes];
}

/** What is different about a thing, and so is what they said it should be. */
const changed = (was: Thing, is: Thing): Firm[] => [
  ...(was.start === is.start ? [] : ["time" as const]),
  ...(was.doer === is.doer ? [] : ["who" as const]),
  ...(was.where === is.where ? [] : ["place" as const]),
];
export const stays = (now: Day, day: Day, keys: readonly string[]): Wanted[] =>
  day.things.flatMap((is): Wanted[] => {
    const was = now.things.find(({ key }) => key === is.key);
    const what = was && keys.includes(is.key) && is.state === "on" ? changed(was, is) : [];
    return what.length ? [{ kind: "keep", thing: is.key, what }] : [];
  });

/** What they said, and which wishes of the day do not count any more because of it. */
export type Fresh = { wishes: Wanted[]; gone: string[] };
/** What counts from now on, once this was done. What was not done was not agreed. */
export function heardIn(began: Pick<Began, "real" | "now">, text: string, did: Did): Fresh {
  const isSo = !did.changed && did.no === undefined && did.says === SO;
  return did.changed || isSo
    ? { wishes: agreed(began, text, did), gone: overruled(began.now, text) }
    : { wishes: [], gone: [] };
}
/** A thing that only had to move along with it is nothing they said. */
function agreed(began: Pick<Began, "real" | "now">, text: string, did: Did): Wanted[] {
  const { now } = began,
    { day } = did,
    { wants } = split(text);
  if (!wants) return [];
  const asked = did.no === undefined ? askedIn(began, text) : [];
  if (!did.changed) {
    const wish = plainly(now, wants),
      hand = wish ? null : handIn(now, wants);
    const what: Firm | null = hand
      ? "who"
      : wish?.how === "at"
        ? "time"
        : wish?.how === "home" || wish?.how === "online"
          ? "place"
          : null;
    const thing = (wish ?? hand)?.thing;
    return thing && what ? [...asked, { kind: "keep", thing: thing.key, what: [what] }] : asked;
  }
  const isNew = ({ key }: Thing) => !now.things.some((one) => one.key === key);
  const who = doerIn(now, wants);
  const named = thingsIn(day, wants),
    // "Can Jo do that?" names nothing, and whatever is Jo's now is what they meant.
    theirs = named.length || !who ? [] : day.things.filter(({ doer }) => doer === who);
  return [
    ...asked,
    ...stays(
      now,
      day,
      [...named, ...theirs].map(({ key }) => key),
    ),
    ...named
      .filter((one) => isNew(one) && one.key === originOf(one.key) && hourIn(day, null, wants) === one.start)
      .map((one): Wanted => ({ kind: "keep", thing: one.key, what: ["time"] })),
  ];
}

/** With this too. A thing that stays at three, and stays with Jo, is one wish about one thing. */
export function add(heard: Heard | undefined, real: Day, day: Day, { wishes: fresh, gone }: Fresh): Heard {
  const { wishes, gone: before } = heard ?? NOTHING,
    old = [...(real.wishes ?? []), ...wishes].filter(isStay);
  const whole = fresh.map((one): Wanted => {
    if (one.kind !== "keep") return one;
    const same = old.filter(({ thing }) => thing === one.thing).flatMap(({ what }) => what);
    return { ...one, what: [...new Set([...same, ...one.what])] };
  });
  const left = wishes.filter(({ key }) => !gone.includes(key));
  return {
    wishes: (withWishes({ ...day, wishes: left }, whole).wishes ?? []).slice(-WISHES),
    gone: [...new Set([...before, ...gone])],
  };
}

/** They keep this plan. What it does in the end, by their own hand too, is what stays, and what it does not do is not asked. */
export function forTheDay(before: Day, after: Day, heard: Heard | undefined): Day {
  if (!heard) return after;
  const isKept = (wish: Wish) =>
    isStay(wish)
      ? after.things.some(({ key, state }) => key === wish.thing && state === "on") &&
        sayWish(after, wish) === wish.says
      : !unkept(withWishes({ ...before, wishes: [] }, [wish]), after).length;
  const day = withWishes(without(after, heard.gone), heard.wishes.filter(isKept));
  return (day.wishes?.length ?? 0) > WISHES ? { ...day, wishes: day.wishes!.slice(-WISHES) } : day;
}
