// "The client call now runs from 3 until 6." Whoever read it wrote a good sentence about that and now and then forgot to write the
// new hour on the stop. Hours that somebody says about a stop by its name need no guessing, so they are held against the words.
import type { Day, Minute } from "../types.ts";
import { asTime, minuteOf } from "./friend.ts";
import type { Friend } from "./friend.ts";

export const HOUR = String.raw`\d{1,2}(?:[:.]\d{2})?(?: ?[ap]\.?m\b\.?)?|noon|midday`;
const RUNS = new RegExp(
  String.raw`(?<what>[\p{L}'’][\p{L}'’ -]*?) (?:(?:now|will|has|have|was|got|is|been|just|going to) )*(?:runs?|running|lasts?|goes|go|extended|is|takes)(?: (?:now|on|over))*(?: from (?<from>${HOUR}))? ?(?:until|till|to|-) (?<until>${HOUR})(?![\d:])`,
  "giu",
);
/** Then it is only thought about, or it is so when something else is. */
const MAYBE = /\b(?:if|unless|could|can|might|may|maybe|perhaps|would|whether|not|never)\b|n['’]t\b/i;
const HALF_A_DAY = 12 * 60;

const wordsOf = (text: string) =>
  (text.toLowerCase().match(/[\p{L}]{3,}/gu) ?? []).filter((one) => !/^(?:the|our|and|now|with)$/.test(one));
/** The first such hour after another one: at six, for something that begins at three in the afternoon, is six in the evening. */
export function hourAfter(said: string, start: Minute): Minute | null {
  if (/^(?:noon|midday)$/i.test(said)) return start < HALF_A_DAY ? HALF_A_DAY : null;
  const [, h, m = "0", half] = /^(\d{1,2})(?:[:.](\d{2}))?(?: ?([ap]))?/i.exec(said)!,
    at = Number(h) * 60 + Number(m);
  if (Number(h) > 23 || Number(m) > 59) return null;
  if (half) {
    const it = (at % HALF_A_DAY) + (half.toLowerCase() === "p" ? HALF_A_DAY : 0);
    return it > start ? it : null;
  }
  return [at, at + HALF_A_DAY].find((one) => one > start && one < 2 * HALF_A_DAY) ?? null;
}
const isAt = (said: string, start: Minute) => hourAfter(said, start - 1) === start;

/** What they read, with every end that was said about a stop and that still stands there as it was before. */
export function withEnds(before: Day, friend: Friend, text: string): Friend {
  const said = text
    .split(/[.;!?\n]+(?!\d)/)
    .flatMap((one) => (MAYBE.test(one) ? [] : [...one.matchAll(RUNS)]));
  if (!said.length || !before.things.length) return friend;
  const ends = new Map<number, Minute>();
  for (const { groups } of said) {
    const { what, from, until } = groups as { what: string; from?: string; until: string },
      named = new Set(wordsOf(what));
    const those = friend.stops.filter(({ title }) => {
      const its = wordsOf(title);
      return its.length > 0 && its.every((one) => named.has(one));
    });
    const [stop] = those,
      was = stop && before.things[stop.n - 1];
    if (!was || those.length > 1) continue;
    const start = minuteOf(stop.start);
    // They wrote down another hour than before: then they have thought about it.
    if (start === null || minuteOf(stop.end) !== was.end || (from && !isAt(from, start))) continue;
    const end = hourAfter(until, start);
    if (end !== null && end !== was.end) ends.set(stop.n, end);
  }
  if (!ends.size) return friend;
  return {
    ...friend,
    stops: friend.stops.map((one) => (ends.has(one.n) ? { ...one, end: asTime(ends.get(one.n)!) } : one)),
  };
}
