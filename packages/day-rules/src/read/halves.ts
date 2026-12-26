import type { Kind } from "../kinds.ts";
import type { Clock, Time } from "./times.ts";

const NOON = 12 * 60;
export type PartOfDay = "morning" | "afternoon" | "evening";
const PARTS: Record<PartOfDay, [number, number]> = {
  morning: [4 * 60, NOON],
  afternoon: [NOON, 18 * 60],
  evening: [17 * 60, 24 * 60],
};
/** The hours of it in which people plan things. */
export const PLANNED_IN: Record<PartOfDay, readonly [from: number, to: number]> = {
  morning: [7 * 60, NOON],
  afternoon: [NOON, 18 * 60],
  evening: [18 * 60, 22 * 60],
};
/** When people do things we know nothing about. */
const ANY_HOURS: readonly [from: number, to: number] = [7.5 * 60, 21.5 * 60];
/** Whoever is up at half past four does things at five. Whoever is still up at one does nothing at two. */
const NIGHT_ENDS = 4 * 60;

export type Timed = {
  time: Time;
  kind: Kind | null;
  part: PartOfDay | null;
  minutes: number;
  /** They write 14:20 for the afternoon, so 9:15 is in the morning. */ is24?: boolean;
  /** It begins a sentence. */ opens?: boolean;
  /** Somebody who comes in hours of their own, said after the day was. It says nothing about the row. */ apart?: boolean;
  /** When this happens, whatever the kind says. */ hours?: readonly [from: number, to: number];
};
export type Settled = {
  start: number;
  end: number | null;
  /** The other time it could just as well be. */ other: number | null;
};

/** "3" is 3 am or 3 pm. */
const candidates = ({ minute, sure }: Clock): number[] =>
  sure || minute < 60 || minute >= NOON ? [minute] : [minute, minute + NOON];
const goesBack = (before: readonly number[], next: readonly number[]) =>
  before.every((one) => next.every((at) => at < one || at > ANY_HOURS[1]));
/** The end is the first one after the start: "from 9 to 5", "10 to 1", "8 to 2 at night". */
const endAfter = (start: number, end: Clock) =>
  [end.minute, end.minute + NOON, end.minute + 2 * NOON].find(
    (m) => m > start && (!end.sure || m === end.minute || m === end.minute + 2 * NOON),
  ) ?? null;

/**
 * Morning or evening? Three hints: the hours in which people do such a thing, the order it was said in, and what is over already.
 * All things are settled together, because "11, 1, 3, 7" only makes sense as a row.
 */
export function settle(items: readonly Timed[], now: number): Settled[] {
  const choices = items.map((item) => candidates(item.time.start));
  const alone = (i: number, at: number) => {
    const { time, kind, part, minutes, is24, hours } = items[i]!;
    const start = time.role === "until" || time.role === "by" ? at - minutes : at;
    const [from, to] = hours ??
      kind?.hours ?? [now < NIGHT_ENDS ? ANY_HOURS[0] : Math.min(ANY_HOURS[0], now), ANY_HOURS[1]];
    let cost = Math.max(0, from - start, start - to) / 60;
    // Whoever says "morning" in the afternoon is not talking about today's.
    if (part && PARTS[part][1] > now && (at < PARTS[part][0] || at > PARTS[part][1])) cost += 10;
    if (is24 && time.start.digital && !time.start.sure && at >= NOON) cost += 2;
    // Hardly anybody works from 9 in the evening to 5 in the morning.
    const until = time.end && endAfter(at, time.end);
    if (until && until > 24 * 60 && !time.start.sure) cost += 2;
    if ((time.end ? (endAfter(at, time.end) ?? at) : at + (time.role === "at" ? minutes : 0)) <= now)
      cost += 1.25;
    // Nobody types in a flight that left an hour ago, when it could be the one tonight.
    else if (at + 60 <= now && !time.end) cost += 0.5;
    return cost;
  };
  // "Before 11" says how long there is time for it. It can stand anywhere in the list. A new sentence may go back in time.
  // "Wedding at 4pm, haircut at 11, dog walk at 9" goes back in time already, so it is no row, and that nine is in the morning.
  const isBack = items.map(
    ({ apart }, i) => i > 0 && !apart && !items[i - 1]!.apart && goesBack(choices[i - 1]!, choices[i]!),
  );
  const isMixed = (i: number) => isBack.slice(0, i).includes(true);
  const after = (before: number, i: number, at: number) => {
    if (items[i]!.apart || isBack[i]) return 0;
    if (isMixed(i)) return at >= ANY_HOURS[1] - 60 ? 0.5 : 0;
    return at >= before ? 0 : items[i]!.time.role === "by" ? 0.5 : items[i]!.opens ? 1 : 2;
  };

  // The cheapest row of times, found one thing at a time.
  let rows = [{ cost: 0, picks: [] as number[] }];
  for (const [i, options] of choices.entries()) {
    rows = options.map((at) => {
      const ways = rows.map((row) => ({
        cost: row.cost + alone(i, at) + (i ? after(row.picks[i - 1]!, i, at) : 0),
        picks: [...row.picks, at],
      }));
      return ways.reduce((a, b) => (b.cost < a.cost ? b : a));
    });
  }
  const { picks } = rows.reduce((a, b) => (b.cost < a.cost ? b : a), {
    cost: Infinity,
    picks: [] as number[],
  });

  // "Before the late shift, gym at 9" is not at 9 in the evening.
  const isTaken = (i: number, at: number) =>
    items.some(({ time }, n) => {
      const end = n !== i && time.end && endAfter(picks[n]!, time.end);
      return end && picks[n]! <= at && at < end;
    });

  return items.map(({ time }, i) => {
    const at = picks[i]!;
    const cost = (m: number) =>
      alone(i, m) +
      (i ? after(picks[i - 1]!, i, m) : 0) +
      (i + 1 < picks.length ? after(m, i + 1, picks[i + 1]!) : 0);
    const other = choices[i]!.find((m) => m !== at && cost(m) - cost(at) < 1 && !isTaken(i, m)) ?? null;
    return { start: at, end: time.end && endAfter(at, time.end), other };
  });
}
