// What the rules can say to somebody who talks to a planner, without a model: does this work, what is in the way, and what
// would work instead. The browser uses it too, to suggest only what can be done.
import {
  agree,
  changes,
  clock,
  HOME,
  inside,
  LeverError,
  letters,
  list,
  nameOf,
  nameThing,
  needsTrust,
  problems,
  pull,
  toTell,
  unkept,
  upper,
  ways,
} from "day-rules";
import type { Change, Day, Minute, Problem, Pull, Temper, Thing } from "day-rules";
import { nameAt, plainly, pullsFor } from "./plain";
import type { Wish } from "./plain";

/**
 * `real`: before any plan. `asked`: the same with what they have just asked of it. `now`: in this plan. `held`: this plan too, and
 * what they said before that has to stay as it is there.
 */
export type Days = { real: Day; asked: Day; now: Day; held?: Day | null };
/** `trust` is only ever offered. No plan does it by itself. */
type Step = Pull | { name: "trust"; args: Pull["args"] };
export type Offer = { says: string; pulls: Step[] };
type Wrong = Pick<Problem, "says"> & Partial<Problem>;

/** What does not work after this and did before, or what they asked for and is not done. */
export function missing({ real, asked, now, held }: Days, day: Day): Wrong[] {
  const all = (from: Day, one: Day): Wrong[] => [
    ...problems(one, real),
    ...unkept(from, one).filter(({ never }) => !never),
  ];
  const before = new Set(all(real, now).map(({ says }) => says));
  const undone = held ? unkept(held, day) : [];
  return [
    ...all(asked, day).filter(({ says }) => !before.has(says)),
    ...undone.map(({ wish }) => ({
      says: `You said before: ${low(now, held!.wishes!.find(({ key }) => key === wish)!.says)}.`,
    })),
  ];
}

/** The day after these, or the sentence that says why not. */
export function after(day: Day, pulls: { name: string; args: unknown }[]): Day | string {
  try {
    return pulls.reduce((now, { name, args }) => pull(now, name, args).day, day);
  } catch (error) {
    if (error instanceof LeverError) return error.message;
    throw error;
  }
}
export const works = (days: Days, pulls: Step[]): Day | null => {
  const day = after(days.now, pulls);
  return typeof day === "string" || missing(days, day).length || !changes(days.now, day).length ? null : day;
};

/** It is like that already. The levers say so too, about whatever is on today. */
export const isSo = ({ thing, how, at }: Wish) =>
  how === "off"
    ? thing.state !== "on"
    : how === "wait"
      ? thing.state === "later"
      : thing.state === "on" &&
        ((how === "at" && thing.start === at) ||
          (how === "home" && thing.where === HOME) ||
          (how === "online" && thing.place === "online"));

/** The one that is about what they asked, before anything that came after it. */
export const worst = (wrong: Wrong[], about: string[]): Wrong | undefined =>
  wrong.find(({ things }) => things?.some((key) => about.includes(key))) ?? wrong[0];

/** Two things that don't go together, both with their hours. Everything else says why by itself. */
export function whyNot(day: Day, { kind, things = [], who = null, says }: Wrong): string {
  const [a, b] = things.map((key) => day.things.find((thing) => thing.key === key));
  if (!a || !b || (kind !== "clash" && kind !== "travel")) return says;
  const [first, next] = a.start <= b.start ? [a, b] : [b, a];
  if (kind === "clash")
    return `${upper(inside(nameOf(day, who)))} can’t do both: ${nameThing(first)} is ${hours(first)}, and ${nameThing(next)} is ${hours(next)}.`;
  const gap = next.start - first.end;
  // A ride that leaves them in the wrong town has a reason of its own.
  if (gap < 0 || gap >= day.travel) return says;
  return `${upper(nameThing(first))} ${agree(first, "ends")} at ${clock(first.end)} and ${nameThing(next)} ${agree(next, "starts")} at ${clock(next.start)}, but the way there takes ${day.travel} minutes.`;
}
const hours = ({ start, end }: Thing) => `${clock(start)} to ${clock(end)}`;

const STEP = 15,
  FURTHEST = 6 * 60;
/** The nearest hour that works, before or after this one. */
function nearest(
  days: Days,
  wish: Wish,
  from: Minute,
  ways: readonly (1 | -1)[] = [1, -1],
  least = STEP,
  more: Pull[] = [],
) {
  const first = Math.round(from / STEP) * STEP;
  for (let far = least; far <= FURTHEST; far += STEP)
    for (const way of ways) {
      const at = first + way * far;
      if (at <= days.now.minute || at === wish.thing.start || isClosedBy(days.now, wish.thing, at)) continue;
      const pulls = [...pullsFor({ thing: wish.thing, how: "at", at }), ...more];
      if (works(days, pulls)) return { at, pulls };
    }
  return null;
}

/** No dentist sees you at half past nine at night. */
const CLOSES = 19 * 60;
const isClosedBy = ({ people }: Day, { with: others, start }: Thing, at: Minute) =>
  at > Math.max(CLOSES, start + 60) &&
  people.some(({ key, role }) => role === "desk" && others.includes(key));

/** "Later" is any later hour that works. null when there is none. */
export function pullsOf(days: Days, wish: Wish): Pull[] | null {
  if (wish.how !== "later" && wish.how !== "earlier") return pullsFor(wish);
  return nearest(days, wish, wish.thing.start, [wish.how === "later" ? 1 : -1], 2 * STEP)?.pulls ?? null;
}

/** What the rules may offer: whom nobody should ask again is not in it. */
type May = { temper: Temper; can: (pull: Pull) => boolean };
const ENOUGH = 2;
const same = (a: Step[], b: Step[]) => JSON.stringify(a) === JSON.stringify(b);
/** Two ways that do work, all of them tried: the nearest hour, and the hour they asked for with one thing more. */
export function offersFor(days: Days, wish: Wish, may: May): Offer[] {
  const { thing, at = wish.thing.start } = wish;
  const found: Offer[] = [];
  const add = (...more: (Offer | null)[]) => {
    for (const one of more)
      if (
        one &&
        found.length < ENOUGH &&
        !found.some(({ pulls, says }) => says === one.says || same(pulls, one.pulls))
      )
        found.push(one);
    return found.length < ENOUGH;
  };
  const waits: Pull[] = [{ name: "later", args: { thing: thing.key } }];
  const another = () =>
    works(days, waits) ? { says: `${upper(nameThing(thing))} another day`, pulls: waits } : null;
  // Whoever wants to be rid of it is not helped by another hour.
  if (wish.how === "off") {
    add(another(), ...offersAbout(days, [thing.key], may, ({ kind }) => kind !== "moved"));
    return found;
  }
  const hourly = (from: ReturnType<typeof nearest>, how = "") =>
    from && { says: `${nameAt(thing, from.at)}${how}`, pulls: from.pulls };
  const hour = nearest(days, wish, at);
  const asAsked = wish.how === "at" ? mended(days, wish, may) : [];
  add(hourly(hour), asAsked[0] ?? null);
  if (add() && hour) add(hourly(nearest(days, wish, at, [hour.at > at ? -1 : 1])));
  if (add())
    add(
      hourly(
        nearest(days, wish, at, [1, -1], STEP, [{ name: "atHome", args: { thing: thing.key } }]),
        ", at home",
      ),
    );
  if (add()) add(...asAsked);
  if (add()) add(another());
  if (add()) add(...offersAbout(days, [thing.key], may));
  // Everybody is busy whenever it could be, so somebody else has to do something for it too.
  for (let far = 60; far <= FURTHEST && add(); far += 60)
    for (const start of [at + far, at - far])
      if (start > days.now.minute && add())
        add(...mended(days, { thing, how: "at", at: start }, may).slice(0, 1));
  return found;
}

/** Done as they asked, and what that breaks mended with one thing more. */
function mended(days: Days, wish: Wish, { temper, can }: May): Offer[] {
  const asked = pullsFor(wish);
  const day = after(days.now, asked);
  if (typeof day === "string") return [];
  const isDear = (pull: Pull) =>
    (pull.name === "later" || pull.name === "drop") &&
    day.things.some(({ key, weight }) => key === pull.args.thing && (weight === 3 || key === wish.thing.key));
  return ways(days.real, day, temper)
    .flatMap(({ ways }) => ways)
    .filter(({ pulls, fixes }) => fixes > 0 && pulls.every((pull) => can(pull) && !isDear(pull)))
    .sort((a, b) => b.fixes - a.fixes || a.pulls.length - b.pulls.length)
    .flatMap(({ pulls }) => {
      const all = [...asked, ...pulls],
        whole = works(days, all);
      const [did, more] = whole ? changes(day, whole) : [];
      if (!did || more) return [];
      return [{ says: both(day, whole!, nameAt(wish.thing, wish.at), wish.thing.key, did), pulls: all }];
    });
}
/** "The dentist at 3 pm, and Jo looks after Leo from 3 pm to 6 pm" */
function both(before: Day, day: Day, first: string, key: string, { thing, kind, says }: Change): string {
  const short = says.replace(INSTEAD, "").replace(/\.$/, "");
  if (thing === key && kind === "moved") return nameAt(day.things.find((one) => one.key === key)!);
  if (thing === key && kind === "shortened")
    return `${first}, until ${clock(day.things.find((one) => one.key === key)!.end)}`;
  if (thing === key && kind !== "home" && kind !== "online")
    return `${short} at ${clock(day.things.find((one) => one.key === key)!.start)}`;
  if (thing === key) return `${first}, ${kind === "home" ? "at home" : kind}`;
  const other = day.things.find((one) => one.key === thing)!;
  if (kind === "moved") return `${first}, and ${nameThing(other)} at ${clock(other.start)}`;
  if (kind === "later") return `${first}, and ${nameThing(other)} another day`;
  return `${first}, and ${low(before, short)}`;
}
const INSTEAD = / instead of [^.]+(?=\.$)/;
/** A sentence as the second half of another one. Names stay as they are. */
export const low = (day: Day, says: string) =>
  day.people.some(({ name }) => inside(name) === name && says.startsWith(name))
    ? says
    : says.charAt(0).toLowerCase() + says.slice(1);

/** The same for something the rules did not understand by themselves: what else can be done about what it was about. */
export function offersAbout(
  days: Days,
  about: string[],
  { temper, can }: May,
  helps = (_: Change) => true,
): Offer[] {
  const found: Offer[] = [];
  for (const { thing, ways: all } of about.length ? ways(days.real, days.now, temper) : [])
    for (const { pulls } of about.includes(thing) ? all : []) {
      const day = pulls.every(can) && works(days, pulls);
      const did = day ? changes(days.now, day) : [];
      if (did.length !== 1 || !helps(did[0]!) || found.some(({ says }) => did[0]!.says.startsWith(says)))
        continue;
      found.push({ says: did[0]!.says.replace(/\.$/, ""), pulls });
      if (found.length === ENOUGH) return found;
    }
  return found;
}

/** "Can Tilda pick up Leo?", and Tilda is only met today. The care stays, and one tap says yes. null: something else is in the way. */
export function asksTrust(days: Days, thing: string, who: string): { says: string; offers: Offer[] } | null {
  const pulls: Step[] = [{ name: "trust", args: { thing, to: who } }];
  if (!needsTrust(days.now, thing, who) || !works(days, pulls)) return null;
  const name = inside(nameOf(days.now, who));
  return {
    says: `You only meet ${name} today. Do you trust them with a child?`,
    offers: [{ says: `${upper(name)} can do it`, pulls }],
  };
}

/** One thing to say about this plan that is sure to work, for whoever doesn't know what to say. */
export function worthSaying(real: Day, now: Day): string | null {
  const days = { real, asked: real, now };
  for (const how of ["later", "earlier"] as const)
    for (const thing of now.things)
      if (thing.state === "on" && !thing.light && thing.start >= 11 * 60 && pullsOf(days, { thing, how })) {
        // "Can lunch be later?" is enough when there is one lunch, and fits on a phone.
        const short = nameThing({ title: thing.title.replace(/ (?:with|for) .+$/, "") }),
          says = (name: string) => `Can ${name} be ${how}?`;
        const isPlain = plainly(now, says(short))?.thing === thing;
        if (isPlain || plainly(now, says(nameThing(thing)))) return says(isPlain ? short : nameThing(thing));
      }
  return null;
}

/** What comes of it when they keep the plan like this: who has to say yes, and who only hears about it. */
export function followsFrom({ real, now }: Days, day: Day): string {
  const touched = new Set(changes(now, day).map(({ thing }) => thing));
  const about = letters(real, day).filter(({ about }) => about.some((key) => touched.has(key)));
  const names = (asks: boolean) =>
    about.filter((one) => one.asks === asks).map(({ to }) => inside(nameOf(day, to)));
  const [asked, told] = [names(true), names(false)];
  if (asked.length) return `${upper(list(asked))} ${asked.length > 1 ? "have" : "has"} to say yes to that.`;
  if (told.length) return `${upper(list(told))} ${told.length > 1 ? "get" : "gets"} a message about it.`;
  // The dentist is not in the day, and has to hear of it all the same.
  const others = [
    ...new Set(
      toTell(real, day)
        .filter(({ thing }) => touched.has(thing))
        .map(({ who }) => who),
    ),
  ];
  return others.length ? `You tell ${list(others)} yourself.` : "Nobody has to agree to that.";
}
