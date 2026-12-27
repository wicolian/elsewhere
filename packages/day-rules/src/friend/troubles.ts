// What a clock can find wrong with a day that somebody who understands people has read. Everything else they know better: this
// looks at hours, at who is where, and at what has to come first, and guesses nothing from the name of a thing.
import {
  driverOf,
  fitsBlock,
  fitTogether,
  hourOf,
  isAhead,
  isAtIt,
  isBusiness,
  isLeft,
  room,
  saidNoTo,
  wayBetween,
  wayTo,
} from "../problems.ts";
import type { Trouble } from "../problems.ts";
import { clock, noStop, whoIn } from "../words.ts";
import { HOME } from "../types.ts";
import type { Block, Day, Thing } from "../types.ts";

/** Two people read a clock differently by this much, and nobody calls that a problem. */
const A_MOMENT = 5;

/** They were down for it at that hour already. Where it is now, on the phone or in a car, changes nothing about that. */
const isInIt = (was: Thing, now: Thing, who: string) =>
  now.doer !== who && was.with.includes(who) && was.start <= now.start && was.end >= now.end;
/** "Take the 8:10 train to Kyoto" is the way already, and whoever is off it is there. */
const isWay = ({ title, place }: Thing) =>
  place === "airport" ||
  /\b(?:train|ferry|bus|tram|metro|taxi|flight|fly|drive|boat|walk|travel|ride|line)\b.*\b(?:to|home|back)\b/i.test(
    title,
  );

const isTrip = ({ title }: Thing) =>
  /\b(?:train|connection|flight|ferry|bus|arrive|drive|travel)\b/i.test(title);

/** "Take the food to the hall", after cooking it at home: they leave at that hour, and the way is in it. */
const isFromHere = (first: Thing, { title }: Thing) =>
  first.where === HOME && /^(?:take|bring|deliver|drive|carry|walk)\b.*\bto\b/i.test(title);

export const nameOfTrouble = ({ kind, things }: Pick<Trouble, "kind" | "things">) =>
  [kind, ...things.map(({ key }) => key)].join(" ");

export function hoursOf(day: Day, before?: Day): Trouble[] {
  const found: Trouble[] = [],
    people = new Map(day.people.map((one) => [one.key, one])),
    old = new Map(before?.things.map((one) => [one.key, one]));
  const add = (kind: Trouble["kind"], things: Thing[], who: string | null, block?: Block) =>
    found.push({
      ...{ kind, things, who, at: Math.max(things[0]!.start, hourOf(day)) },
      ...(block ? { block } : {}),
    });
  const ahead = day.things.filter((one) => isAhead(day, one) && one.state === "on");

  for (const thing of day.things)
    if (thing.state !== "on" && isAhead(day, thing) && thing.weight === 3 && thing.firm.includes("today"))
      add("nobody", [thing], null);

  for (const thing of ahead) {
    const was = old.get(thing.key);
    if (was !== thing && before && thing.start < hourOf(day) && was?.start !== thing.start)
      add("past", [thing], thing.doer);
    if (thing.stuck !== null) add("stuck", [thing], null);
    else if (thing.doer === null || !people.has(thing.doer)) add("nobody", [thing], null);
    for (const key of thing.after ?? []) {
      const first = day.things.find((one) => one.key === key);
      if (first?.state !== "on" || first.end <= thing.start) continue;
      // The cake waited for your train. It does not when your sister collects it.
      if (first.doer !== thing.doer && old.get(key)?.doer === old.get(thing.key)?.doer && isTrip(first))
        continue;
      const why = `${named(first)} is only over at ${clock(first.end)}`;
      add("blocked", [thing, first], thing.doer, {
        ...{ key: `first-${first.key}`, who: thing.doer ?? "you", from: first.start, until: first.end },
        ...{ where: null, why },
      });
    }
  }

  for (const block of day.blocks) {
    if (block.until <= hourOf(day) || !people.has(block.who)) continue;
    for (const thing of ahead) {
      const was = old.get(thing.key);
      if (saidNoTo(block, thing)) {
        const isThen = thing.start < block.until && thing.end > block.from;
        if (isThen || !isLeft(was, thing, block.who)) add("blocked", [thing], block.who, block);
        continue;
      }
      // When others have time is for whoever plans to weigh, and they said it in words: "Eirik is on the mainland" is where the
      // bank is. Only your own hours are hours.
      if (people.get(block.who)!.role !== "you") continue;
      const isIn = isAtIt(thing, block.who);
      if (!isIn || fitsBlock(thing, block)) continue;
      // Nobody asked them for more than what they were down for when they told their day.
      if (was && isInIt(was, thing, block.who)) continue;
      if (Math.max(thing.start, block.from) + A_MOMENT < Math.min(thing.end, block.until))
        add("blocked", [thing], block.who, block);
    }
  }

  for (const thing of ahead) {
    const driver = driverOf(day, thing);
    if (!driver) continue;
    const way = wayTo(day, thing);
    // Somebody who said they can drive can drive: "a broken wrist, she can't milk" is no hour at which she is away.
    const isAllDay = ({ from, until }: Block) =>
      day.things.every(({ start, end }) => from <= start && until >= end);
    const block = day.blocks.find(
      (one) => one.who === driver.key && !isAllDay(one) && one.from < way.end && one.until > way.start,
    );
    if (block) add("blocked", [thing], driver.key, block);
    for (const other of ahead)
      if (other !== thing && other.doer === driver.key && other.start < way.end && other.end > way.start)
        add("clash", [other, thing], driver.key);
  }

  for (let i = 0; i < ahead.length; i++)
    for (let j = i + 1; j < ahead.length; j++) {
      const [a, b] = ahead[i]!.start <= ahead[j]!.start ? [ahead[i]!, ahead[j]!] : [ahead[j]!, ahead[i]!];
      const who = [a.doer, ...a.with]
        .filter((one) => one !== null && isAtIt(a, one) && isAtIt(b, one))
        .sort((x, y) => +(people.get(y!)?.role === "you") - +(people.get(x!)?.role === "you"))
        .find((one) => people.has(one!) && !isBusiness(people.get(one!)!));
      if (!who) continue;
      // Sunday helps with the cooking and fetches the gas, and the vet is there while Kiprop holds the cow. How others divide
      // their time is up to them, as long as nobody has to do two things alone.
      if (people.get(who)?.role !== "you" && (a.doer !== who || b.doer !== who)) continue;
      const between = room(a, b);
      if (between < -A_MOMENT) {
        if (!fitTogether(a, b)) add("clash", [a, b], who);
      } else if (!isWay(a) && !isFromHere(a, b) && between + A_MOMENT < wayBetween(day, a, b))
        add("travel", [a, b], who);
    }
  const fine = new Set([...(day.friend?.fine ?? []), ...day.things.flatMap(({ way }) => way?.fine ?? [])]);
  return found.filter((one) => !fine.has(nameOfTrouble(one))).sort((x, y) => x.at - y.at);
}

/** Their titles are whole sentences: "Vet checks the pregnant cow". So they are quoted, and nothing is built from them. */
const named = ({ title }: Thing) => `“${title}”`;

export function sayHours(day: Day, { kind, things, who, block }: Trouble): string {
  const [a, b] = things as [Thing, Thing | undefined];
  switch (kind) {
    case "clash":
      return `${named(a)} and ${named(b!)} are at the same time for ${whoIn(day, who)}.`;
    case "travel": {
      const minutes = Math.max(0, room(a, b!));
      return `${minutes ? `Only ${minutes} minutes` : "No time"} between ${named(a)} and ${named(b!)} for ${whoIn(day, who)}, and the way takes about ${wayBetween(day, a, b!)} minutes.`;
    }
    case "blocked":
      return block!.key.startsWith("first-")
        ? `${noStop(block!.why)}, and ${named(a)} has to wait for that.`
        : `${named(a)} does not work for ${whoIn(day, who)} then. ${noStop(block!.why)}.`;
    case "stuck":
      return `${noStop(a.stuck!)}.`;
    case "past":
      return `${named(a)} can't start at ${clock(a.start)}, because it is already ${clock(hourOf(day))}.`;
    case "nobody":
      return a.state === "on"
        ? `Nobody is there for ${named(a)} yet.`
        : `${named(a)} still has to happen today.`;
  }
}
