// What you give up with one plan, and what you get for it, next to the one we would keep. Eight whole days look alike.
// The one or two things in which they differ are the choice.
import {
  agree,
  changes,
  clock,
  doesThing,
  doThis,
  doThing,
  inside,
  list,
  nameOf,
  nameThing,
  originOf,
  problems,
  upper,
  type Day,
  type Thing,
} from "day-rules";
import type { Plan } from "../../live/types";
import { title } from "./captions";

/** `gives`: the price of this plan. `gets`: what is better in it, or the rest of the price. Both are sentences without the stop. */
export type Trade = {
  gives: string;
  gets: string | null;
  /** nothing about it is worth choosing */ isSame: boolean;
  /** the same for two that differ in nothing */ mark: string;
};
type Say = { says: string; heavy: number };

export function trade(real: Day, pick: Day, day: Day, used: Set<string>): Trade {
  const gives: Say[] = [],
    gets: Say[] = [];
  for (const now of day.things) {
    if (now.light) continue;
    const there = pick.things.find(({ key }) => key === now.key);
    const was = real.things.find(({ key }) => key === now.key);
    if (!there || !was) continue;
    const lost = price(was, now),
      lostThere = price(was, there);
    if (lost > lostThere) gives.push({ says: loss(day, was, now), heavy: (lost - lostThere) * now.weight });
    else if (lost < lostThere)
      gets.push({ says: gain(was, now, there), heavy: (lostThere - lost) * now.weight });
    // Just as dear, and still another day: a different hour, or somebody else.
    else if (lost && loss(day, was, now) !== loss(pick, was, there))
      gives.push({ says: loss(day, was, now), heavy: 0.4 * now.weight });
  }
  for (const [who, { minutes, until, says, longer }] of careOf(day)) {
    const other = careOf(pick).get(who);
    const less = other?.minutes ?? 0;
    if (who === "you" || Math.abs(minutes - less) < 45) continue;
    if (minutes > less) gives.push({ says: less ? longer : says, heavy: less ? 1 : 2.4 });
    else gets.push({ says: other!.until > until ? `${longer}, not ${clock(other!.until)}` : says, heavy: 1 });
  }
  gives.sort((a, b) => b.heavy - a.heavy);
  gets.sort((a, b) => b.heavy - a.heavy);
  const mark = [...gives, "for", ...gets].map((one) => (typeof one === "string" ? one : one.says)).join();
  const unsaid = gives.find(({ says }) => !used.has(says)),
    first = unsaid ?? gives[0];
  if (first) {
    used.add(first.says);
    // Another row says that already. Then what is better in it is what sets it apart, and says so first.
    const better = !unsaid && gets.find(({ says }) => !used.has(says));
    if (better) {
      used.add(better.says);
      return { gives: better.says, gets: first.says, isSame: false, mark };
    }
    const more = unsaid ? gets[0] : (gives[1] ?? gets[0]);
    return { gives: first.says, gets: more?.says ?? null, isSame: false, mark };
  }
  // It costs nothing more. Then what is better is what there is to say.
  const [better, ...more] = gets;
  return {
    gives: better?.says ?? "Nearly the same day",
    gets: more[0]?.says ?? null,
    isSame: !better,
    mark,
  };
}

/** The things that are not what they are in our pick. Those get the paint. */
export function differing(real: Day, pick: Day, day: Day): Set<string> {
  const same = (a: Thing | undefined, b: Thing) =>
    a?.state === b.state &&
    (b.state !== "on" ||
      (a.start === b.start &&
        a.end === b.end &&
        a.doer === b.doer &&
        a.where === b.where &&
        a.ride === b.ride));
  const mine = new Set(changes(real, day).map(({ thing }) => thing));
  return new Set(
    day.things
      .filter((t) => {
        const there = pick.things.find(({ key }) => key === t.key);
        return there ? !same(there, t) : mine.has(t.key);
      })
      .map(({ key }) => key),
  );
}

export const itStays = (t: Thing) => `${upper(nameThing(t))} stays at ${clock(t.start)}`;
/** What the plan decides, in one line: the big thing that stays, or else what it costs. */
export function decision(real: Day, day: Day): string | null {
  const pairs = real.things
    .filter((t) => t.state === "on" && !t.light)
    .flatMap((was) => {
      const now = day.things.find(({ key }) => key === was.key);
      return now ? [{ was, now, lost: price(was, now) }] : [];
    });
  // A big thing that stays is news when it was in trouble, and else when nothing else has to give.
  const wrong = new Set(problems(real).flatMap(({ things }) => things));
  const big = pairs.find(
    ({ was, lost }) => was.weight === 3 && !lost && (wrong.has(was.key) || !pairs.some(({ lost }) => lost)),
  );
  if (big) return itStays(big.now);
  // What matters most is what they look for first.
  const [worst] = pairs
    .filter(({ lost }) => lost)
    .sort((a, b) => b.was.weight - a.was.weight || b.lost - a.lost);
  return worst ? loss(day, worst.was, worst.now) : null;
}

/** Above a plan: what you do or what changes. That the big thing stays is the news of whoever protects it, and of nobody else. */
export function lead(real: Day, day: Day, planner: string): string | null {
  const says = decision(real, day);
  return planner !== "big" && real.things.some((t) => itStays(t) === says)
    ? (doThis(real, day) ?? says)
    : says;
}

/** Who does now what somebody said no to: "You have Leo now, not Dad". */
export function insteadOf(real: Day, day: Day, who: string): string | null {
  const gone = shifts(real).filter(({ doer }) => doer === who);
  if (!gone.length) return null;
  const now = shifts(day).filter(
    ({ doer, from, until }) => doer !== who && gone.some((g) => from < g.until && until > g.from),
  );
  const names = [...new Set(now.map(({ doer }) => nameOf(day, doer)))];
  if (!names.length) return null;
  const has =
    names.length > 1 || names[0] === "you"
      ? now[0]!.what.replace(/^has/, "have").replace(/^is/, "are")
      : now[0]!.what;
  return `${upper(list(names))} ${has} now, not ${inside(nameOf(day, who))}`;
}

const asked = ({ letters }: Plan) => letters.filter(({ asks }) => asks).map(({ to }) => to);

/** How much of a thing is gone, from nothing to all of it. */
function price(was: Thing, now: Thing): number {
  if (now.state === "off") return 5;
  if (now.state !== "on") return 4;
  if (now.doer !== was.doer) return 3;
  if (now.place !== was.place && now.place === "online") return 2.5;
  if (now.start !== was.start) return 2;
  if (now.where !== was.where) return 1.5;
  return now.end < was.end ? 1 : 0;
}

/** "The big pitch goes online." */
function loss(day: Day, was: Thing, now: Thing): string {
  const it = upper(nameThing(now));
  if (now.state === "off") return `${it} ${agree(now, "is")} off`;
  if (now.state !== "on") return `${it} ${agree(now, "waits")} for another day`;
  if (now.doer !== was.doer) return upper(doesThing(day, now));
  const at = now.start !== was.start ? ` at ${clock(now.start)}` : "";
  if (now.place !== was.place && now.place === "online")
    return `${it} ${agree(now, "goes")} online${at && `,${at}`}`;
  if (at) return `${it} ${agree(now, "moves")} to ${clock(now.start)}`;
  if (now.where !== was.where)
    return now.place === "home"
      ? `${it} ${agree(now, "happens")} at home`
      : `${it} ${agree(now, "is")} at ${now.where}`;
  return `${it} ${agree(now, "ends")} at ${clock(now.end)}`;
}

/** Said of what the other plan would cost you: "The dentist still happens, at 2:30 pm." */
function gain(was: Thing, now: Thing, there: Thing): string {
  const it = upper(nameThing(now));
  // Another day is better than never, and it is still not today.
  if (now.state !== "on") return `${it} ${agree(now, "waits")} for another day`;
  if (there.state !== "on") return `${it} still ${agree(now, "happens")}, at ${clock(now.start)}`;
  if (there.doer !== was.doer) return `You ${doThing(now) ?? `do ${nameThing(now)}`} yourself`;
  if (there.place === "online" && now.place !== "online")
    return now.start === was.start
      ? `${it} ${agree(now, "happens")} in person`
      : `${it} ${agree(now, "moves")} to ${clock(now.start)}`;
  // It was at one all along. That it still is, is what you get.
  if (there.start !== was.start)
    return now.start === was.start ? itStays(now) : `${it} ${agree(now, "is")} at ${clock(now.start)}`;
  return there.where !== was.where
    ? `${title(now)} ${agree(now, "stays")} put`
    : `${it} ${agree(now, "goes")} on until ${clock(now.end)}`;
}

type Visit = { minutes: number; until: number; says: string; longer: string };
/** Who looks after somebody, from when to when. Two turns that follow each other are one. */
export function careOf(day: Day): Map<string, Visit> {
  const care = new Map<string, Visit>();
  for (const { doer, from, until, what } of shifts(day)) {
    const before = care.get(doer);
    const says = `${upper(nameOf(day, doer))} ${doer === "you" ? what.replace(/^has/, "have").replace(/^is/, "are") : what} from ${clock(from)} to ${clock(until)}`;
    care.set(doer, {
      minutes: (before?.minutes ?? 0) + until - from,
      until,
      says: before ? `${before.says} and from ${clock(from)} to ${clock(until)}` : says,
      longer: `${upper(nameOf(day, doer))} ${what} until ${clock(until)}`,
    });
  }
  return care;
}

type Shift = { doer: string; from: number; until: number; what: string; thing: string };
export function shifts(day: Day): Shift[] {
  const all: Shift[] = [];
  for (const t of day.things
    .filter((t) => t.light && t.state === "on" && t.doer)
    .sort((a, b) => a.start - b.start)) {
    const child = day.people.find((p) => p.role === "child" && t.with.includes(p.key));
    const what = child
      ? `has ${child.name}`
      : t.place === "home"
        ? `is home for ${nameThing(t)}`
        : `covers ${nameThing(t)}`;
    const last = all.findLast(({ doer }) => doer === t.doer);
    if (last && last.until >= t.start && last.what === what) last.until = Math.max(last.until, t.end);
    else all.push({ doer: t.doer!, from: t.start, until: t.end, what, thing: originOf(t.key) });
  }
  return all;
}

/** Why this one, when there is a plain reason that is true next to every other day that works. */
export function whyThis(day: Day, plan: Plan, others: { day: Day; plan: Plan }[]): string | null {
  const rest = others.filter(({ plan: p }) => !p.failed && !p.problems.length && p.shape !== plan.shape);
  if (!rest.length) return null;
  const kept = (d: Day) => d.things.filter((t) => t.state === "on" && !t.light).length;
  if (rest.every((o) => kept(o.day) < kept(day))) return "It keeps more of your day than any other";
  // "Asks: nobody" stands next to it, and that is the fewest there can be.
  if (asked(plan).length && rest.every((o) => asked(o.plan).length > asked(plan).length))
    return "It asks the fewest people";
  const big = day.things.filter((t) => t.weight === 3 && !t.light);
  const isWhole = (d: Day) =>
    big.every((t) => {
      const same = d.things.find(({ key }) => key === t.key);
      return same?.state === "on" && same.start === t.start && same.doer === t.doer && same.where === t.where;
    });
  const like = rest.filter((o) => isWhole(o.day));
  const helped = (d: Day) =>
    shifts(d).reduce((sum, { doer, from, until }) => sum + (doer === "you" ? 0 : until - from), 0);
  if (!big.length || !like.length) return null;
  if (helped(day) && like.every((o) => helped(o.day) > helped(day)))
    return "Of all that keep the big thing, it takes the least of anybody’s time".replace(
      "the big thing",
      nameThing(big[0]!),
    );
  return null;
}
