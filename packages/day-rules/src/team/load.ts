import { inThing, isAhead, canDoNothing, room, wayBetween } from "../problems.ts";
import { needsAnswer, news } from "../news.ts";
import { cameFrom } from "../parts.ts";
import type { Day, Minute, Person, Thing } from "../types.ts";

/** One person's day, next to the one they had. */
export type Load = {
  who: string;
  /** Minutes they are at something from now on. */
  busy: number;
  /** Minutes they do for somebody else, that they did not have before. */
  extra: number;
  /** When their last thing ends, or null with nothing left. */
  endsAt: Minute | null;
  /** By how many minutes they stay longer than they would have. */
  later: number;
};

/** The people of a team. Whoever you only have a call with is not one of them. */
export const mates = (day: Day): Person[] => day.people.filter(({ role }) => role === "adult");
/** Can't come at all today. */
export const isAway = (day: Day, who: string) =>
  day.blocks.some(
    (one) => one.who === who && canDoNothing(one) && one.from <= day.minute && one.until >= 1440,
  );

export const theirs = (day: Day, who: string): Thing[] =>
  day.things.filter((one) => one.state === "on" && isAhead(day, one) && inThing(one, who));
const minutes = (day: Day, things: Thing[]) =>
  things.reduce((sum, { start, end }) => sum + end - Math.max(start, day.minute), 0);
const endOf = (things: Thing[]) => (things.length ? Math.max(...things.map(({ end }) => end)) : null);

/** Who carries what, in the order of the team. */
export function loads(before: Day, after: Day): Load[] {
  return mates(after).map(({ key }) => {
    const now = theirs(after, key),
      was = theirs(before, key);
    const taken = now.filter((one) => one.doer === key && !inThing(cameFrom(before, one) ?? one, key)),
      end = endOf(now);
    return {
      who: key,
      busy: minutes(after, now),
      extra: minutes(after, taken),
      endsAt: end,
      later: Math.max(0, (end ?? 0) - (endOf(was) ?? end ?? 0)),
    };
  });
}

/** What somebody of the team is in charge of now and was not before, also when they were going to be there anyway. */
export const takenOver = (before: Day, after: Day, who: string): Thing[] =>
  theirs(after, who).filter((one) => one.doer === who && (cameFrom(before, one) ?? one).doer !== who);

/** What a way out asks of a team, as numbers. */
export type TeamMeasure = {
  problems: number;
  /** Who has to say yes, and who only hears of it. Nobody is in both. */
  asks: string[];
  tells: string[];
  /** Minutes that change hands, the most one person takes, and how many are in charge of something new. */
  taken: number;
  heaviest: number;
  takers: number;
  /** The most minutes anybody is busy. */
  fullest: number;
  /** Minutes people stay longer, all together. */
  overtime: number;
  /** Things with another time, things that don't happen today, and things that change hands in the middle. */
  moved: number;
  gone: number;
  shared: number;
  /** Things nobody had to touch. */
  extra: number;
  /** What today is about happens as planned, by one person from start to end. */
  keptBig: boolean;
  /** The shortest gap anybody who takes something over has, up to an hour. */
  gap: number;
};

const MOST_GAP = 60;

export function teamMeasure(
  before: Day,
  after: Day,
  problems: number,
  broken: ReadonlySet<string>,
): TeamMeasure {
  const carried = loads(before, after);
  const takers = carried.filter(({ extra }) => extra > 0);
  const heard = news(before, after).filter(({ who }) => !isAway(after, who));
  const asks = [...new Set(heard.filter(needsAnswer).map(({ who }) => who))];
  const m = {
    ...{ problems, asks, taken: 0, moved: 0, gone: 0, shared: 0, extra: 0, keptBig: true },
    tells: [...new Set(heard.map(({ who }) => who))].filter((who) => !asks.includes(who)),
    heaviest: Math.max(0, ...carried.map(({ extra }) => extra)),
    takers: carried.filter(({ who }) => takenOver(before, after, who).length).length,
    fullest: Math.max(...carried.map(({ busy }) => busy)),
    overtime: carried.reduce((sum, { later }) => sum + later, 0),
    gap: MOST_GAP,
  };
  for (const { extra } of takers) m.taken += extra;
  for (const was of before.things) {
    if (was.state !== "on" || !isAhead(before, was)) continue;
    const parts = after.things.filter((one) => one === was || cameFrom(before, one) === was),
      on = parts.filter(({ state }) => state === "on");
    if (!on.length) m.gone += was.weight;
    else {
      if (on.every(({ start }) => start !== was.start)) m.moved++;
      m.shared += on.length - 1;
    }
    if (parts.some((one) => one !== was) && !broken.has(was.key)) m.extra++;
    if (
      was.weight === 3 &&
      !on.some(({ start, end, where }) => start === was.start && end === was.end && where === was.where)
    )
      m.keptBig = false;
  }
  for (const { who } of takers) {
    const mine = theirs(after, who).sort((a, b) => a.start - b.start);
    for (const [i, one] of mine.slice(1).entries())
      m.gap = Math.min(m.gap, Math.max(0, room(mine[i]!, one) - wayBetween(after, mine[i]!, one)));
  }
  return m;
}
