import { atThing, clock, doThing, nameOf, nameThing, noStop, upper } from "./words.ts";
import { HOME } from "./types.ts";
import type { Block, Day, Minute, Person, Problem, Thing } from "./types.ts";

/** A problem before anybody has put it in words. The planner looks at thousands of these. */
export type Trouble = { kind: Problem["kind"]; things: Thing[]; block?: Block; who: string | null; at: Minute };

const same = (a: string, b: string) => a === b || a.trim().toLowerCase() === b.trim().toLowerCase();
export const online = (thing: Thing) => thing.place === "online";
const samePlace = (a: Thing, b: Thing) => same(a.where, b.where) && (a.place === b.place || same(a.where, HOME));
const overlap = (a: { start: Minute; end: Minute }, b: { start: Minute; end: Minute }) => Math.max(a.start, b.start) < Math.min(a.end, b.end);

/** Two things one person can do at once: one of them only needs you there, and the other is there too, or online. */
export const fitTogether = (a: Thing, b: Thing) => (a.light || b.light) && (online(a) || online(b) || samePlace(a, b));
export const travelBetween = (day: Pick<Day, "travel">, a: Thing, b: Thing) => (online(a) || online(b) || samePlace(a, b) ? 0 : day.travel);
/** Can the person do the thing while the block lasts? */
export const fitsBlock = (thing: Thing, block: Block) => block.where !== null && (online(thing) || same(thing.where, block.where));
export const inThing = (thing: Thing, who: string) => thing.doer === who || thing.with.includes(who);
/** Still to come, or happening now. */
export const isAhead = (day: Day, thing: Thing) => thing.end > day.minute;

/** Everything wrong with a day, earliest first. `before` is the day it was made from. */
export function troubles(day: Day, before?: Day): Trouble[] {
  const found: Trouble[] = [];
  const people = new Map(day.people.map((p) => [p.key, p]));
  const add = (kind: Problem["kind"], things: Thing[], who: string | null, at: Minute, block?: Block) =>
    found.push({ kind, things, who, at: Math.max(at, day.minute), ...(block ? { block } : {}) });

  if (before) for (const thing of movedIntoThePast(day, before)) add("past", [thing], thing.doer, thing.start);

  const ahead: Thing[] = [];
  for (const thing of day.things) {
    if (!isAhead(day, thing)) continue;
    if (thing.state === "on") ahead.push(thing);
    else if (thing.firm.includes("today")) add("nobody", [thing], null, thing.start);
  }

  for (const thing of ahead) {
    const doer = thing.doer === null ? undefined : people.get(thing.doer);
    if (!doer || doer.role === "child") add("nobody", [thing], doer?.key ?? null, thing.start);
    if (thing.stuck !== null) add("stuck", [thing], null, thing.start);
  }

  for (const block of day.blocks) {
    if (block.until <= day.minute || !people.has(block.who)) continue;
    for (const thing of ahead) {
      if (!inThing(thing, block.who) || fitsBlock(thing, block)) continue;
      const time = { start: block.from, end: block.until };
      if (overlap(thing, time)) add("blocked", [thing], block.who, Math.max(thing.start, block.from), block);
      else if (block.where !== null && !online(thing) && room(thing, time) < day.travel)
        add("travel", [thing], block.who, Math.max(thing.start, block.from), block);
    }
  }

  for (let i = 0; i < ahead.length; i++) {
    for (let j = i + 1; j < ahead.length; j++) {
      const [a, b] = ahead[i]!.start <= ahead[j]!.start ? [ahead[i]!, ahead[j]!] : [ahead[j]!, ahead[i]!];
      const clash = overlap(a, b);
      if (clash ? fitTogether(a, b) : room(a, b) >= travelBetween(day, a, b)) continue;
      const who = inBoth(a, b, people);
      if (who) add(clash ? "clash" : "travel", [a, b], who, b.start);
    }
  }
  return found.sort((x, y) => x.at - y.at);
}

/** Minutes between two things that do not overlap. */
export const room = (a: { start: Minute; end: Minute }, b: { start: Minute; end: Minute }) => Math.max(a.start, b.start) - Math.min(a.end, b.end);

/** One person who is in both. You before anybody else. A business can serve two people at once. */
function inBoth(a: Thing, b: Thing, people: Map<string, Person>): string | null {
  let first: string | null = null;
  for (const who of [a.doer, ...a.with]) {
    if (who === null || !inThing(b, who)) continue;
    const role = people.get(who)?.role;
    if (role === "you") return who;
    if (role !== undefined && role !== "desk") first ??= who;
  }
  return first;
}

function movedIntoThePast(day: Day, before: Day): Thing[] {
  const old = new Map(before.things.map((t) => [t.key, t]));
  return day.things.filter((t) => {
    const was = old.get(t.key);
    return t.state === "on" && t.start < day.minute && was?.start !== t.start;
  });
}

/** What still does not work in this day, one plain sentence each. An empty list means the day works. */
export const problems = (day: Day, before?: Day): Problem[] =>
  troubles(day, before).map((t) => ({ kind: t.kind, things: t.things.map((x) => x.key), who: t.who, at: t.at, says: upper(say(day, t)) }));

function say(day: Day, { kind, things, who, block }: Trouble): string {
  const [a, b] = things as [Thing, Thing | undefined];
  const name = nameOf(day, who);
  switch (kind) {
    case "clash": return `${name} can't ${both(day, a, b!, who!)} at the same time.`;
    case "travel": {
      const [from, to, minutes] = block
        ? a.start < block.from ? [nameThing(a), place(block), block.from - a.end] : [place(block), nameThing(a), a.start - block.until]
        : [nameThing(a), nameThing(b!), room(a, b!)];
      const time = minutes > 0 ? `only ${minutes} minutes` : "no time";
      return `${name} ${who === "you" || name === "you" ? "have" : "has"} ${time} to get from ${from} to ${to}, and it takes ${day.travel}${minutes > 0 ? "" : " minutes"}.`;
    }
    case "blocked": {
      const why = noStop(block!.why);
      return a.doer === who ? `${why}, so ${name} can't ${doThing(a) ?? `be ${atThing(day, a, who!)}`}.` : `${why}, so ${nameThing(a)} can't happen like this.`;
    }
    case "stuck": return `${noStop(a.stuck!)}, so ${nameThing(a)} can't happen as planned.`;
    case "past": return `${nameThing(a)} can't start at ${clock(a.start)}, because it is already ${clock(day.minute)}.`;
    case "nobody": {
      if (a.state !== "on") return doThing(a) ? `somebody still has to ${doThing(a)} today.` : `${nameThing(a)} still has to happen today.`;
      if (who) return `${name} is a child and can't be in charge of ${nameThing(a)}.`;
      return doThing(a) ? `nobody is there to ${doThing(a)} at ${clock(a.start)}.` : `nobody is down for ${nameThing(a)} at ${clock(a.start)}.`;
    }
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
