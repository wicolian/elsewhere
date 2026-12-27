import { isLate, isWaitingFor } from "./due.ts";
import { canTake, isFixed } from "./fixed.ts";
import { hoursOf, sayHours } from "./friend/troubles.ts";
import { isHere, soonest, whereYouAre } from "./here.ts";
import { strays } from "./journey.ts";
import type { Stray } from "./journey.ts";
import { cameFrom, originOf } from "./parts.ts";
import { agree, atThing, clock, doThing, nameThing, noStop, personOf, upper, whoIn } from "./words.ts";
import { HOME } from "./types.ts";
import type { Block, Day, Minute, Person, Problem, Thing } from "./types.ts";

/** A problem before anybody has put it in words. The planner looks at thousands of these. */
export type Trouble = {
  kind: Problem["kind"];
  things: Thing[];
  who: string | null;
  at: Minute;
  block?: Block;
  /** Who should do it, when somebody else does and can't. */
  whose?: string;
  /** The ride that leaves them in the wrong town. It is the second thing. */
  stray?: Stray["why"];
};

const same = (a: string, b: string) => a === b || a.trim().toLowerCase() === b.trim().toLowerCase();
/** The internet is down: everything goes on, and nothing over a screen. */
export const ONLINE = "Online";
export const online = (thing: Thing) => thing.place === "online";
const isTwoTowns = (a: Thing, b: Thing) => !!a.far && !!b.far && a.far.town !== b.far.town;
const samePlace = (a: Thing, b: Thing) =>
  !isTwoTowns(a, b) && same(a.where, b.where) && (a.place === b.place || same(a.where, HOME));
const overlap = (a: { start: Minute; end: Minute }, b: { start: Minute; end: Minute }) =>
  Math.max(a.start, b.start) < Math.min(a.end, b.end);

/** Two things one person can do at once: one of them only needs you there, and the other is there too, or online. */
export const fitTogether = (a: Thing, b: Thing) =>
  (a.light || b.light) && (online(a) || online(b) || samePlace(a, b));
type Ways = Pick<Day, "travel" | "usual">;
/** A taxi, a lift, or somebody who has a car of their own. */
const isDriven = ({ ride, whose }: Pick<Thing, "ride" | "whose">) =>
  ride !== undefined && (ride !== "bus" || whose !== undefined);
/** How long it takes to get to this thing. */
export const lengthOfWay = (day: Ways, thing: Pick<Thing, "ride" | "whose">) =>
  isDriven(thing) ? (day.usual ?? day.travel) : day.travel;
/** From one thing to the next. Whoever took a taxi there takes one home. */
export const travelBetween = (day: Ways, a: Thing, b: Thing) =>
  online(a) || online(b) || samePlace(a, b)
    ? 0
    : isTwoTowns(a, b)
      ? Math.max(a.far!.minutes, b.far!.minutes)
      : lengthOfWay(day, same(b.where, HOME) ? a : b);
/** What has to lie between two things: the way, and at an airport the time you have to be there before it leaves. */
export const wayBetween = (day: Ways, first: Thing, next: Thing) => {
  const travel = travelBetween(day, first, next);
  return travel && travel + (next.early ?? 0);
};
/** Can the person do the thing while the block lasts? */
export const fitsBlock = (thing: Thing, block: Block) =>
  (block.only === true && block.about !== undefined && originOf(block.about) !== originOf(thing.key)) ||
  (block.not === undefined
    ? block.where !== null && (online(thing) || same(thing.where, block.where))
    : block.not === ONLINE
      ? !online(thing)
      : online(thing) || (block.not === null ? same(thing.where, HOME) : !same(thing.where, block.not)));
/** Can do nothing at all then, wherever it is. */
export const canDoNothing = ({ where, not }: Block) => where === null && not === undefined;
export const inThing = (thing: Thing, who: string) => thing.doer === who || thing.with.includes(who);
/** In it, and there while it lasts. Vilma waits for the report, and is free to do something else until then. */
export const isAtIt = (thing: Thing, who: string) => inThing(thing, who) && !isWaitingFor(thing, who);
/** They said no to this very thing. Another hour is the same question again, unless it is in time for them after all. */
export const saidNoTo = ({ about, who }: Block, thing: Thing) =>
  about !== undefined &&
  originOf(about) === originOf(thing.key) &&
  (isWaitingFor(thing, who) ? isLate(thing) : inThing(thing, who) || thing.ride === who);
/** Still to come, or happening now. */
export const isAhead = (day: Day, thing: Thing) => thing.end > hourOf(day);
/** The hour it is on this day. "It is 11 now and my gas has run out", typed at noon or the evening before: then it is 11. */
export const hourOf = ({ minute, friend }: Day) => Math.max(minute, friend?.hour ?? minute);

/** Everything wrong with a day, earliest first. `before` is the day it was made from. */
export function troubles(day: Day, before?: Day): Trouble[] {
  if (day.friend) return hoursOf(day, before);
  const found: Trouble[] = [];
  const people = new Map(day.people.map((p) => [p.key, p]));
  const add = (
    kind: Problem["kind"],
    things: Thing[],
    who: string | null,
    at: Minute,
    more: Pick<Trouble, "block" | "whose" | "stray"> = {},
  ) => found.push({ kind, things, who, at: Math.max(at, day.minute), ...more });

  if (before) {
    const old = rowsOf(before);
    for (const thing of day.things) {
      if (thing.state !== "on" || old.get(thing.key) === thing) continue;
      if (thing.start < day.minute && old.get(thing.key)?.start !== thing.start)
        add("past", [thing], thing.doer, thing.start);
      const was = old.get(thing.key) ?? cameFrom(before, thing);
      const no = day.blocks.find((block) => saidNoTo(block, thing) && !isLeft(was, thing, block.who));
      if (no && isAhead(day, thing)) add("blocked", [thing], no.who, thing.start, { block: no });
      const whose = givenAway(day, before, thing, was);
      if (whose !== null && isAhead(day, thing)) add("nobody", [thing], thing.doer, thing.start, { whose });
      const here = whereYouAre(before);
      if (
        here &&
        isAhead(day, thing) &&
        inThing(thing, here.who) &&
        thing.start < soonest(before, thing, here.who)
      )
        add("travel", [thing], here.who, thing.start, { block: here });
    }
    for (const { thing, who, ride, why } of strays(before, day))
      if (thing.stuck === null) add("travel", [thing, ride], who, thing.start, { stray: why });
  }

  const ahead: Thing[] = [];
  for (const thing of day.things) {
    if (!isAhead(day, thing)) continue;
    if (thing.state === "on") ahead.push(thing);
    else if (isFixed(day, thing, "today")) add("nobody", [thing], null, thing.start);
  }

  for (const thing of ahead) {
    const doer = thing.doer === null ? undefined : people.get(thing.doer);
    if (!doer || doer.role === "child") add("nobody", [thing], doer?.key ?? null, thing.start);
    if (thing.stuck !== null) add("stuck", [thing], null, thing.start);
  }

  for (const thing of ahead) {
    const { off, doer } = thing;
    if (off && doer !== null && overlap(thing, { start: off.from, end: off.until }))
      add("blocked", [thing], doer, thing.start, {
        block: { ...off, key: `off-${thing.key}`, who: doer, where: null },
      });
  }

  for (const block of day.blocks) {
    if ((block.until <= day.minute && !isHere(day, block)) || !people.has(block.who)) continue;
    for (const thing of ahead) {
      if (!(isAtIt(thing, block.who) || saidNoTo(block, thing)) || fitsBlock(thing, block)) continue;
      const time = { start: block.from, end: block.until };
      if (overlap(thing, time) && !found.some((one) => one.block === block && one.things[0] === thing))
        add("blocked", [thing], block.who, Math.max(thing.start, block.from), { block });
      else if (block.where !== null && !online(thing) && room(thing, time) < lengthOfWay(day, thing))
        add("travel", [thing], block.who, Math.max(thing.start, block.from), { block });
    }
  }

  for (const thing of ahead) {
    const driver = driverOf(day, thing);
    if (!driver) continue;
    const way = wayTo(day, thing);
    const block = day.blocks.find(
      (b) =>
        b.who === driver.key &&
        overlap(way, { start: b.from, end: b.until }) &&
        (typeof b.not !== "string" || same(thing.where, b.not)),
    );
    if (block) add("blocked", [thing], driver.key, way.start, { block });
    for (const other of ahead)
      if (other !== thing && inThing(other, driver.key) && overlap(way, other))
        add("clash", [other, thing], driver.key, way.start);
  }

  for (let i = 0; i < ahead.length; i++) {
    for (let j = i + 1; j < ahead.length; j++) {
      const [a, b] = ahead[i]!.start <= ahead[j]!.start ? [ahead[i]!, ahead[j]!] : [ahead[j]!, ahead[i]!];
      const clash = overlap(a, b);
      if (clash ? fitTogether(a, b) : room(a, b) >= wayBetween(day, a, b)) continue;
      const who = inBoth(a, b, people);
      if (who) add(clash ? "clash" : "travel", [a, b], who, b.start);
    }
  }
  return found.sort((x, y) => x.at - y.at);
}

/** What they had already, or a part of it: nobody asks them for more. */
export const isLeft = (was: Thing | undefined, now: Thing, who: string) =>
  was?.state === "on" &&
  (inThing(was, who) || was.ride === who) &&
  was.where === now.where &&
  was.start <= now.start &&
  was.end >= now.end;

/** Whoever drives somebody else to it. */
export const driverOf = (day: Day, { ride }: Thing): Person | undefined =>
  ride === undefined ? undefined : day.people.find(({ key }) => key === ride);
/** The time it takes to get there. */
export const wayTo = (day: Ways, { start }: Thing) => ({
  start: start - (day.usual ?? day.travel),
  end: start,
});

/** Minutes between two things that do not overlap. */
export const room = (a: { start: Minute; end: Minute }, b: { start: Minute; end: Minute }) =>
  Math.max(a.start, b.start) - Math.min(a.end, b.end);

/** A clinic can serve two people at once, in two places. But there is only one bride. */
export const isBusiness = ({ role, name }: Person) =>
  role === "desk" && !/\b(?:bride|groom|couple|newlyweds)\b/i.test(name);

/** One person who is in both. You before anybody else. */
function inBoth(a: Thing, b: Thing, people: Map<string, Person>): string | null {
  let first: string | null = null;
  for (const who of [a.doer, ...a.with]) {
    if (who === null || !isAtIt(a, who) || !isAtIt(b, who)) continue;
    const person = people.get(who);
    if (person?.role === "you") return who;
    if (person && !isBusiness(person)) first ??= who;
  }
  return first;
}

/** The planner compares thousands of days with the same one. */
const rows = new WeakMap<Day, Map<string, Thing>>();
function rowsOf(day: Day): Map<string, Thing> {
  let found = rows.get(day);
  if (!found) rows.set(day, (found = new Map(day.things.map((t) => [t.key, t]))));
  return found;
}

/** Whose thing it was, when it went to somebody who can't do it: your teeth, or Priya's side of a call with Priya. */
function givenAway(day: Day, before: Day, thing: Thing, was: Thing | undefined): string | null {
  if (!was || was.doer === null || thing.doer === null || was.doer === thing.doer) return null;
  const person = personOf(before, thing.doer);
  // Whoever was only met and is a helper now may do what helpers do.
  const asTrusted =
    person?.met && !personOf(day, person.key)?.met ? { ...before, people: day.people } : before;
  return !person || person.role === "child" || canTake(asTrusted, was, person.key) ? null : was.doer;
}

/** What still does not work in this day, one plain sentence each. An empty list means the day works. */
export const problems = (day: Day, before?: Day): Problem[] =>
  troubles(day, before ?? day).map((t) => ({
    kind: t.kind,
    things: t.things.map((x) => x.key),
    who: t.who,
    at: t.at,
    says: upper(day.friend ? sayHours(day, t) : say(day, t)),
  }));

function say(day: Day, { kind, things, who, block, whose, stray }: Trouble): string {
  const [a, b] = things as [Thing, Thing | undefined];
  const name = whoIn(day, who);
  // Fifty minutes across town are news to somebody who drives. Only the bus takes that long.
  const byBus = (thing: Thing) => (thing.ride === "bus" && !isDriven(thing) ? " by bus" : "");
  switch (kind) {
    case "clash":
      return `${name} can't ${both(day, a, b!, who!)} at the same time.`;
    case "travel": {
      if (stray) return sayStray(day, a, b!, who!, stray);
      const [from, to, minutes] = block
        ? a.start < block.from
          ? [nameThing(a), place(block), block.from - a.end]
          : [place(block), nameThing(a), a.start - block.until]
        : [nameThing(a), nameThing(b!), room(a, b!)];
      const time = minutes > 0 ? `only ${minutes} minutes` : "no time";
      return `${name} ${who === "you" || name === "you" ? "have" : "has"} ${time} to get from ${from} to ${to}, and it takes ${b ? travelBetween(day, a, b) : lengthOfWay(day, a)}${minutes > 0 ? "" : " minutes"}${byBus(b && !same(b.where, HOME) ? b : a)}${b?.early ? `. You have to be there ${b.early} minutes before` : ""}.`;
    }
    case "blocked": {
      const why = noStop(block!.why);
      return a.doer === who
        ? `${why}, so ${name} can't ${doThing(a) ?? `be ${atThing(day, a, who!)}`}.`
        : `${why}, so ${nameThing(a)} can't happen like this.`;
    }
    case "stuck":
      return `${noStop(a.stuck!)}, so ${nameThing(a)} can't happen as planned.`;
    case "past":
      return `${nameThing(a)} can't start at ${clock(a.start)}, because it is already ${clock(day.minute)}.`;
    case "nobody": {
      if (a.state !== "on")
        return doThing(a)
          ? `somebody still has to ${doThing(a)} today.`
          : `${nameThing(a)} still has to happen today.`;
      if (whose !== undefined)
        return `${name} can't ${doThing(a) ?? `be ${atThing(day, a, whose)}`} for ${whoIn(day, whose)}.`;
      if (who) return `${name} is a child and can't be in charge of ${nameThing(a)}.`;
      return doThing(a)
        ? `nobody is there to ${doThing(a)} at ${clock(a.start)}.`
        : `nobody is down for ${nameThing(a)} at ${clock(a.start)}.`;
    }
  }
}

function sayStray(day: Day, thing: Thing, ride: Thing, who: string, why: Stray["why"]): string {
  const name = whoIn(day, who),
    there = `be ${atThing(day, thing, who)}`,
    does = thing.doer === who ? (doThing(thing) ?? there) : there;
  switch (why) {
    case "gone":
      return `without ${nameThing(ride)} ${name} can't ${does}.`;
    case "late":
      return `${nameThing(ride)} ${agree(ride, "comes")} too late, so ${name} can't ${does}.`;
    case "side":
      return `${nameThing(thing)} ${agree(thing, "is")} at the other end of ${nameThing(ride)}, so ${name} can't be there at ${clock(thing.start)}.`;
    case "empty":
      return `there is nothing left to do at the other end of ${nameThing(thing)}, so ${name} ${name === "you" ? "don't" : "doesn't"} need it.`;
    case "pointless":
      return `without ${nameThing(ride)} ${name} ${name === "you" ? "don't" : "doesn't"} need ${nameThing(thing)}.`;
  }
}

const place = (block: Block) => (same(block.where!, HOME) ? "home" : block.where!);

/** "be at the dentist and in the stand-up", "be at the dentist and pick up Leo". */
function both(day: Day, a: Thing, b: Thing, who: string): string {
  const does = (thing: Thing) => (thing.doer === who ? doThing(thing) : null);
  const [x, y] = [does(a), does(b)];
  if (x === null) return `be ${atThing(day, a, who)} and ${y ?? atThing(day, b, who)}`;
  return `${x} and ${y ?? `be ${atThing(day, b, who)}`}`;
}
