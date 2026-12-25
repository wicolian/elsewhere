import { applyShock } from "../src/index.ts";
import type { Block, Day, Shock, Thing } from "../src/index.ts";
import { slowProblems } from "../test/slow.ts";
import { dice } from "./dice.ts";
import type { Dice } from "./dice.ts";
import { blocksOf, everydayOf, HOUSEHOLDS, nameOfPart, peopleOf } from "./households.ts";
import type { Household } from "./households.ts";
import { JOBS, TRIPS } from "./ideas.ts";
import type { Idea, Truth } from "./ideas.ts";
import { TROUBLES } from "./troubles.ts";

export type MadeUp = {
  seed: number;
  /** Whose day it is: "teaches, has a partner and a child". */
  who: string;
  /** The kind of trouble, for the table. */
  trouble: string;
  /** The day before anything went wrong. It works. */
  whole: Day;
  shock: Shock;
  /** The day that needs a plan. */
  day: Day;
  /** What may happen to each thing, by its key. */
  truth: Map<string, Truth>;
};
export type Setting = { day: Day; home: Household; dice: Dice };

const QUARTER = 15;
const MOST_TRIES = 40;

export function madeUp(seed: number): MadeUp {
  const roll = dice(seed);
  // A day that this trouble does not touch is no test, so roll again. The seed still decides everything.
  for (;;) {
    const home = roll.one(HOUSEHOLDS),
      [job, work] = roll.one(Object.entries(JOBS));
    const { day: whole, truth } = wholeDay(home, work, roll);
    if (whole.things.length < 5) continue;
    const [trouble, happens] = roll.one(TROUBLES);
    const shock = happens({ day: whole, home, dice: roll });
    if (!shock) continue;
    const day = applyShock(whole, shock);
    if (slowProblems(day).size)
      return { seed, who: `${job}, ${home.name}`, trouble, whole, shock, day, truth };
  }
}

/** Fills a day from 5 to 14 things that fit together, the ones that can't be left out first. */
function wholeDay(home: Household, work: Idea[], roll: Dice): { day: Day; truth: Map<string, Truth> } {
  const size = 5 + roll.upTo(10);
  const trip = roll.chance(0.12) ? roll.one(TRIPS) : [];
  const school = home.ideas.filter(
    (i) => i.with.includes("child") && i.firm.includes("today") && roll.chance(0.8),
  );
  const others = roll
    .shuffled([...work, ...roll.shuffled(everydayOf(home)).slice(0, 12)])
    .filter((i) => !school.includes(i));
  const blocks = blocksOf(home, roll),
    travel = roll.one([10, 15, 20, 20, 30]);

  const things: Thing[] = [],
    truth = new Map<string, Truth>(),
    parts = new Set<string>();
  for (const idea of [...trip, ...school, ...others]) {
    if (things.length === size) break;
    const thing = placed(idea, home, things, truth, blocks, travel, roll);
    if (!thing) continue;
    things.push(thing);
    truth.set(thing.key, idea.truth);
    for (const part of [...idea.with, idea.by]) if (part) parts.add(part);
  }
  things.sort((a, b) => a.start - b.start);
  return {
    day: { minute: nowFor(things, roll), travel, wrong: null, people: peopleOf(home, parts), things, blocks },
    truth,
  };
}

function placed(
  idea: Idea,
  home: Household,
  things: Thing[],
  truth: Map<string, Truth>,
  blocks: Block[],
  travel: number,
  roll: Dice,
): Thing | null {
  const named = (words: string) => words.replace(/\{(\w+)\}/g, (_, part: string) => nameOfPart(home, part));
  const title = named(idea.title),
    minutes = roll.one(idea.minutes);
  // Now and then the other one at home does it.
  const other =
    idea.truth.own || idea.truth.by === "work" || idea.weight === 3
      ? null
      : home.members.find((m) => m.part === "partner")?.part;
  const doer = idea.by ?? (other && !idea.with.includes(other) && roll.chance(0.2) ? other : "you");
  const isForgotten = idea.obvious && roll.chance(0.3);
  for (let tries = 0; tries < MOST_TRIES; tries++) {
    const start = idea.from * 60 + QUARTER * roll.upTo(((idea.to - idea.from) * 60) / QUARTER + 1);
    const thing: Thing = {
      key: title.toLowerCase().replace(/[^a-z]+/g, "-"),
      title,
      place: idea.place,
      where: named(idea.where),
      start,
      end: start + minutes,
      doer,
      with: idea.with,
      weight: idea.weight,
      firm: isForgotten ? [] : idea.firm,
      light: idea.light,
      state: "on",
      stuck: null,
    };
    const inOrder = things.every(
      (t) =>
        (truth.get(t.key)!.before !== title || t.end <= start) &&
        (idea.truth.before !== t.title || thing.end <= t.start),
    );
    if (inOrder && thing.end <= 24 * 60 && fits(thing, things, blocks, travel)) return thing;
  }
  return null;
}

const isTrip = (t: Thing) => t.place === "airport" || (t.place === "station" && t.weight === 3);

function fits(thing: Thing, things: Thing[], blocks: Block[], travel: number): boolean {
  const people = [thing.doer!, ...thing.with];
  // Whoever has left for Rome does not come back for dinner.
  if (things.some((t) => isTrip(t) && thing.end > t.start && thing.place !== "online")) return false;
  const apart = (a: { start: number; end: number }, b: { start: number; end: number }, gap: number) =>
    a.end + gap <= b.start || b.end + gap <= a.start;
  const gapTo = (place: string, where: string) =>
    thing.place === "online" || place === "online" || thing.where === where ? 0 : travel;
  return (
    things.every(
      (t) =>
        !people.some((p) => t.doer === p || t.with.includes(p)) || apart(thing, t, gapTo(t.place, t.where)),
    ) &&
    blocks.every(
      (b) =>
        !people.includes(b.who) ||
        (b.where !== null && (thing.place === "online" || thing.where === b.where)) ||
        apart(thing, { start: b.from, end: b.until }, b.where === null ? 0 : gapTo("", b.where)),
    )
  );
}

/** Most trouble comes in the morning. Some comes when half the day is over, and some the evening before. */
function nowFor(things: Thing[], roll: Dice): number {
  if (roll.chance(0.2)) return -30 * (2 + roll.upTo(8));
  const first = Math.min(...things.map((t) => t.start));
  return roll.chance(0.25) ? 11 * 60 + 5 * roll.upTo(36) : Math.max(6 * 60 + 30, first - 5 * roll.upTo(18));
}
