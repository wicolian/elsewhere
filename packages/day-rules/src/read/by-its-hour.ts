// "The 5:40 train is cancelled", "my 3 o'clock moved to 5", "the 7pm thing is off": people call a thing by the hour it has.
import { kindOf } from "../kinds.ts";
import type { Thing } from "../types.ts";
import { flat } from "./text.ts";
import { timesIn } from "./times.ts";
import type { Clock } from "./times.ts";

type Known = Pick<Thing, "title" | "start">;
export type ByHour<T> = {
  thing: T;
  /** The sentence without that hour. Whatever hour is left in it is a new one. */
  rest: string;
  /** The sentence is about it from its first word: "my 3 o'clock is ill" is not about you. */
  leads: boolean;
  /** "No 5:40 train today" */
  none: boolean;
};

const HOUR = "(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)";
const HALF_DAY = "(?: ?(?:[ap]m\\b|[ap]\\.m\\.?))";
const SAID = [
  `(?:half(?: past)?|(?:a )?quarter (?:past|to)|(?:five|ten|twenty|twenty[- ]five) (?:past|to)) (?:\\d{1,2}|${HOUR})${HALF_DAY}?`,
  `\\d{1,2}[:.]\\d{2}${HALF_DAY}?`,
  `(?:\\d{1,2}|${HOUR})(?: ?o'? ?clock|${HALF_DAY})`,
  "noon|midday",
  "\\d{1,2}",
].join("|");
const LEAD = "(?:(?:and|but|so|also|now|because|sorry|oh|just heard|looks like) )*";
const CALLED = new RegExp(
  `(?:^${LEAD})?(?:\\b(?<own>the|my|our|your|this|that|there's no|there is no|no) |(?<=^${LEAD}))(?<hour>${SAID})(?![\\w:]|\\.\\d)`,
  "g",
);
/** "The train at 5:40" */
const AT_ITS_HOUR = new RegExp(
  `(?:^${LEAD})?\\b(?:the|my|our|your) (?<name>(?:[\\p{L}'-]+ ){1,3})at (?<hour>${SAID})(?![\\w:]|\\.\\d)`,
  "gu",
);
/** Nobody looks up when the train leaves before they say that it is cancelled. */
const ABOUT_THEN = 10;
/** What says nothing about which of two things at that hour it is. */
const ANY = /^(?:thing|one|appointment|slot|booking|event|plan|session)$/;
/** Where the name of the thing is over: "the 9:30 call | is off". */
export const VERB =
  /(?:'s|'re|\b(?:is|are|was|were|isn't|aren't|has|have|hasn't|got|gets|just|now|can|can't|cannot|could|will|won't|wants?|needs?|moved|starts?|begins?|leaves?|runs?|goes|comes|to|at|by|for|from|until|till|today|tonight|cancell?ed|called|delayed|late|off|full|fell|never|didn't|doesn't|and|or|because|as|since|if)\b)/;
const A_DAY = 24 * 60,
  HALF = A_DAY / 2;

/** The thing they call by its hour. Null when nothing begins then, and when what they call it is something else: the 5:40 bus is not the train. */
export function byItsHour<T extends Known>(said: string, things: readonly T[]): ByHour<T> | null {
  const low = flat(said);
  for (const m of low.matchAll(AT_ITS_HOUR)) {
    const { name, hour } = m.groups!,
      [time] = timesIn(hour!);
    if (!time || VERB.test(name!)) continue;
    const thing = things.find((one) => far(time.start, one) === 0 && isNamed(wordsIn(name!), one));
    const to = m.index + m[0].length;
    if (thing)
      return {
        thing,
        rest: low.slice(0, to - hour!.length - "at ".length) + low.slice(to).trimStart(),
        leads: m.index === 0,
        none: false,
      };
  }
  for (const m of low.matchAll(CALLED)) {
    const { own, hour } = m.groups!,
      after = low.slice(m.index + m[0].length),
      [time] = timesIn(hour!);
    if (!time) continue;
    const name = after.split(VERB)[0]!.trim(),
      named = wordsIn(name);
    // "The 3 kids are ill" counts them, and "the 11 got moved" does not.
    if (/^\d{1,2}$/.test(hour!) && name && !ANY.test(name)) continue;
    // "5:40 train cancelled" names it. "11:30 dentist" is only a plan.
    const called = things.filter((one) => far(time.start, one) <= (named.length ? ABOUT_THEN : 0));
    const [thing] = called
      .filter((one) => !named.length || isNamed(named, one))
      .sort((a, b) => far(time.start, a) - far(time.start, b));
    if (!thing) continue;
    return {
      thing,
      rest: `${low.slice(0, m.index + m[0].length - hour!.length).trimEnd()} ${after.trimStart()}`.trim(),
      leads: m.index === 0,
      none: /\bno$/.test(own ?? ""),
    };
  }
  return null;
}
/** Minutes between the hour they say and the one it has. "3" is both threes, and 15:00 is one. */
function far({ minute, sure }: Clock, { start }: Known): number {
  const round = sure ? A_DAY : HALF,
    apart = Math.abs(minute - start) % round;
  return Math.min(apart, round - apart);
}
const wordsIn = (name: string) =>
  (name.match(/\p{L}+/gu) ?? []).filter((word) => word.length > 2 && !ANY.test(word));
const isNamed = (words: readonly string[], { title }: Known) => words.some((word) => isCalled(word, title));
const isCalled = (word: string, title: string) =>
  title
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .some((one) => one === word || (word.length > 3 && one.replace(/s$/, "") === word.replace(/s$/, ""))) ||
  (kindOf(word) !== null && kindOf(word) === kindOf(title));

const IS_FULL =
  "(?:'s|'re| is| are| got) (?:all |now |already |completely |totally )*(?:full|over ?booked)\\b";
const NEW_HOUR =
  "(?:'s|'re| is| are| has| will)?(?: now| only| actually| just)* (?:at|starts?|starting|begins?|leaves?|leaving|departs?|goes|going|comes?|coming|be at)\\b.*\\d";
/** What is news about a thing that has its hour for a name, and would be a plan about any other. */
const SOUNDS_NEW = new RegExp(
  `^${LEAD}(?:the|my|our|your|this|that)?(?: [\\p{L}' ]+?)??(?:${NEW_HOUR})`,
  "u",
);
export const FULL = new RegExp(IS_FULL);

/** "The 5:40 train now leaves at 6:10", "the 9am class is full", "no 5:40 train today" */
export function isNewsByHour(said: string, things: readonly Known[]): boolean {
  const found = byItsHour(said, things);
  return (
    found !== null && (found.none || (found.leads && (FULL.test(found.rest) || SOUNDS_NEW.test(found.rest))))
  );
}
