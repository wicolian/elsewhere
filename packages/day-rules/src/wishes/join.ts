import type { Day, Wanted, Wish } from "../types.ts";
import { agree, clock, doesThing, nameOf, nameThing, upper } from "../words.ts";

/** What they ask of every plan, in a few words, so that it fits on a chip. */
export function sayWish(day: Day, wish: Wanted): string {
  if (wish.kind === "spare") return `Not ${nameOf(day, wish.who)}`;
  if (wish.kind === "home") return `Home by ${clock(wish.from)}`;
  if (wish.kind === "drive") return "No driving";
  if (wish.kind === "free")
    return wish.until >= MIDNIGHT
      ? `Free from ${clock(wish.from)}`
      : `Free from ${clock(wish.from)} to ${clock(wish.until)}`;
  const thing = day.things.find(({ key }) => key === wish.thing)!;
  const name = upper(nameThing(thing));
  if (wish.kind === "wait") return `${name} can wait`;
  const holds = (what: (typeof wish.what)[number]) => wish.what.includes(what);
  if (holds("time") && holds("who")) return `${name} ${agree(thing, "stays")}`;
  if (holds("time")) return `${name} ${agree(thing, "stays")} at ${clock(thing.start)}`;
  if (holds("who") && thing.doer !== null) return doesThing(day, thing);
  return holds("place")
    ? `${name} ${agree(thing, "stays")} where it is`
    : `${name} still ${agree(thing, "happens")}`;
}
export const MIDNIGHT = 24 * 60;

/** The day with these wishes too. A new one about the same thing takes the place of the old one. */
export function withWishes(day: Day, fresh: readonly Wanted[]): Day {
  if (!fresh.length) return day;
  const all = new Map((day.wishes ?? []).map((one) => [one.key, one]));
  for (const one of fresh) {
    const key = aim(one);
    // The newest one comes last, where people look for what they just said.
    all.delete(key);
    all.set(key, { key, says: sayWish(day, one), ...one });
  }
  return { ...day, wishes: [...all.values()] };
}

/** Taken back. After the last one the day is as if nobody had ever asked for anything. */
export function withoutWish(day: Day, key: string): Day {
  const { wishes = [], ...rest } = day;
  const left: Wish[] = wishes.filter((one) => one.key !== key);
  return left.length === wishes.length ? day : left.length ? { ...rest, wishes: left } : rest;
}

/** What it is about. It can't both stay and wait, and nobody is home by five and by six. */
function aim(wish: Wanted): string {
  switch (wish.kind) {
    case "spare":
      return `wish-not-${wish.who}`;
    case "keep":
    case "wait":
      return `wish-${wish.thing}`;
    case "free":
      return `wish-free-${wish.from}`;
    default:
      return `wish-${wish.kind}`;
  }
}
