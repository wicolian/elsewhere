import type { Minute } from "../types.ts";
import { flat } from "./text.ts";
import { lengthsIn } from "./times.ts";

/** "In an hour", "in 45 minutes": an hour of the day for whoever knows what time it is, and not how long anything takes. */
const SOON =
  /\bin (?:just |only |about |around |under |less than )?(?:half an|an?|\d+(?:\.\d)?|one|two|three|four|five|ten|fifteen|twenty|thirty|a couple of)[ -]?(?:hours?|hrs?|h|minutes?|mins?|m)\b(?: and a half)?/;
/** "It gets me there in an hour" is how long the way takes. */
const HOW_LONG = /\b(?:takes?|gets?|getting|make it|makes it|walk|drive|cycle|run) (?:.* )?$/;

export const isSoon = (said: string): boolean => soonIn(said, 0) !== null;

/** When that is, and the words without it. To the next five minutes, because nobody means 9:03. */
export function soonIn(said: string, now: Minute): { at: Minute; words: string } | null {
  const found = SOON.exec(flat(said));
  if (!found || HOW_LONG.test(flat(said).slice(0, found.index))) return null;
  const [long] = lengthsIn(found[0]);
  if (!long) return null;
  const words = `${said.slice(0, found.index)} ${said.slice(found.index + found[0].length)}`;
  return { at: Math.round((now + long.minutes) / 5) * 5, words };
}

/** "My car won't start and I have to be at a wedding in an hour": what comes after the "and" did not go wrong. It is still on. */
const STILL_ON =
    /^(?:i|we)(?:'ve got| have got|'ve| have| need| must| still have| still need|'m supposed|'m due|'m meant)\b/,
  AT_AN_HOUR = /^(?:my |our |the )?[\p{L}' -]+?(?:'s| is| starts?| begins?) in\b/u,
  LATER_TODAY = /\b(?:tonight|this (?:morning|afternoon|evening))\b/;
export const isStillOn = (said: string, hasTime: boolean): boolean =>
  STILL_ON.test(said)
    ? hasTime || isSoon(said) || LATER_TODAY.test(said)
    : AT_AN_HOUR.test(said) && isSoon(said);
