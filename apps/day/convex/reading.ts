// What somebody wrote has been read, by a model or by the rules. This decides what of it becomes part of the day. It is the
// same for both, because neither is to be trusted: one makes things up, and the other misunderstands.
// The browser shows the same thing while somebody types, so nothing in here needs a server.
import { applyShock, HOME, nameOf } from "day-rules";
import type { Day, Person, Shock, Thing } from "day-rules";
import type { Infer } from "convex/values";
import { PEOPLE, THINGS, TITLE_CHARS } from "./sizes";
import type { found } from "./schema";

export type Found = Infer<typeof found>;
export type Read = { day: Day; unsure: string[]; changed: boolean };

const NAME_CHARS = 40, WHY_CHARS = 160, INKS = 8, LATEST = 36 * 60, NOT_SURE = 5, FARTHEST = 240;
const line = (text: string, most: number) => text.replace(/\s+/g, " ").trim().slice(0, most);
const isMinute = (at: number) => Number.isInteger(at) && at >= 0 && at <= LATEST;
const isSpan = (from: number, until: number) => isMinute(from) && isMinute(until) && from < until;

export function takeIn(before: Day, { people, things, shock, unsure }: Found): Read {
  const left: string[] = [];
  // Somebody the day knows already is that person, whatever the reader calls them.
  const known = new Map(before.people.map(({ key }) => [key, key]));
  const all: Person[] = [...before.people];
  for (const { key, name: given, role, side } of people) {
    const name = line(given, NAME_CHARS);
    const same = all.find((one) => one.name.toLowerCase() === name.toLowerCase());
    if (same) known.set(key, same.key);
    if (same || !name || role === "you") continue;
    if (all.length >= PEOPLE) { left.push(`There is no room for ${name}. A day holds ${PEOPLE} people at most.`); continue; }
    const own = free(name, all);
    known.set(key, own);
    all.push({ key: own, name, role, side, ink: all.length % INKS });
  }
  const who = (key: string | null) => (key === null ? null : (known.get(key) ?? null));

  const fresh: Thing[] = [], names = new Map(before.things.map(({ key }) => [key, key]));
  const accept = (all: Found["things"]) => all.flatMap((thing): Thing[] => {
    const title = line(thing.title, TITLE_CHARS), { start, end, place } = thing;
    if (!title) return [];
    if (!isSpan(start, end)) return left.push(`When is "${title}"?`), [];
    if (before.things.length + fresh.length >= THINGS) return left.push(`There is no room for "${title}". A day holds ${THINGS} things at most.`), [];
    const doer = thing.doer === null ? null : (who(thing.doer) ?? "you");
    const key = free(title, [...before.things, ...fresh]);
    const own: Thing = {
      key, title, place, start, end, doer, light: thing.light, weight: thing.weight, firm: [...new Set(thing.firm)], state: "on", stuck: null,
      where: place === "home" ? HOME : place === "online" ? "Online" : line(thing.where, TITLE_CHARS) || title,
      with: [...new Set(thing.with.map(who))].filter((one): one is string => one !== null && one !== doer),
    };
    names.set(thing.key, key);
    fresh.push(own);
    return [own];
  });
  const day: Day = { ...before, people: all, things: [...before.things, ...accept(things)] };
  const trouble = shock && whatIsLeft(day, { ...shock, add: accept(shock.add) }, who, (key) => names.get(key) ?? null);
  return {
    day: trouble ? applyShock(day, trouble) : day,
    unsure: [...left, ...unsure.map((one) => line(one, WHY_CHARS))].slice(0, NOT_SURE),
    changed: day.things.length > before.things.length || all.length > before.people.length || trouble !== null,
  };
}

/** What the rules were sure of stays as it is. A model only adds what they could not make out. */
export function together(sure: Found, more: Found): Found {
  const same = (a: Found["things"][number], b: Found["things"][number]) => a.start === b.start || a.title.toLowerCase() === b.title.toLowerCase();
  return {
    people: [...sure.people, ...more.people],
    things: [...sure.things, ...more.things.filter((one) => !sure.things.some((known) => same(known, one)))],
    shock: sure.shock ?? more.shock,
    unsure: more.unsure,
  };
}

type Find = (key: string) => string | null;
/** The part of a shock that is about people and things there are. Null when that is nothing. */
function whatIsLeft(day: Day, shock: Shock, who: Find, what: Find): Shock | null {
  const blocks = shock.blocks.flatMap((block, i) => {
    const key = who(block.who);
    if (key === null || !isSpan(block.from, block.until)) return [];
    const why = line(block.why, WHY_CHARS) || `${nameOf(day, key)} can't.`;
    return [{ ...block, who: key, key: `told-${day.blocks.length + i}`, where: block.where && line(block.where, TITLE_CHARS), why }];
  });
  const about = <T extends { thing: string }>(all: T[]) => all.flatMap((one) => (what(one.thing) === null ? [] : [{ ...one, thing: what(one.thing)! }]));
  const move = about(shock.move).filter(({ start, end }) => isSpan(start, end));
  const stuck = about(shock.stuck).map(({ thing, why }) => ({ thing, why: line(why, WHY_CHARS) || "It can't happen." }));
  const travel = shock.travel !== null && shock.travel >= 0 && shock.travel <= FARTHEST ? Math.round(shock.travel) : null;
  if (!blocks.length && !move.length && !stuck.length && !shock.add.length && travel === null) return null;
  return { says: line(shock.says, WHY_CHARS) || "My day just changed.", blocks, add: shock.add, move, stuck, travel };
}

/** A key nobody has yet, that a model can still make sense of. */
function free(words: string, taken: { key: string }[]): string {
  const base = words.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, NAME_CHARS) || "one";
  let key = base;
  for (let n = 2; taken.some((one) => one.key === key); n++) key = `${base}-${n}`;
  return key;
}
