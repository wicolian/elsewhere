import { soundsWrong } from "./sounds.ts";
import { flat, inside, trim } from "./text.ts";
import type { Span } from "./text.ts";
import { isOnlyTimes, lengthsIn, timesIn } from "./times.ts";

const BRACKETS = /[([]([^()[\]\n]*)[)\]]/g;
/** "Call at 4 (online)", "lunch (with Sam)": as good as without the brackets. */
const PART_OF_IT = /^(?:online|remote|virtual|(?:with|at|in|on|near) \S+(?: \S+)?)$/;
/** "Dentist (Leo)" */
const ONE_WORD = /^[\p{L}'-]+$/u;

/**
 * What people add in brackets is an aside: "drop off Mia (Jo can do it if needed)". It must never cost them the stop, so it
 * is taken out here, without moving anything else in the text. An aside may still say something of its own.
 */
export function withoutBrackets(source: string): { text: string; asides: Span[] } {
  const asides: Span[] = [];
  const text = source.replace(BRACKETS, (all: string, said: string, at: number) => {
    const low = flat(said).trim();
    if (!/\p{L}{2}/u.test(low) || (ONE_WORD.test(low) && !soundsWrong(low)) || isOnlyTime(low)) return all;
    if (PART_OF_IT.test(low)) return ` ${said} `;
    // "Kim (my sister)" is one person.
    if (/^\p{Lu}[\p{L}-]*\s*$/u.test(source.slice(0, at)) && /^(?:my|our) [\p{L}-]+$/u.test(low))
      return " ".repeat(all.length);
    asides.push(trim(source, { from: at + 1, to: at + 1 + said.length }));
    return " ".repeat(all.length);
  });
  return { text, asides };
}

const isOnlyTime = (low: string): boolean => {
  const span = { from: 0, to: low.length },
    lengths = [...lengthsIn(low)];
  return lengths.length > 0
    ? !/[a-z]/.test(
        lengths
          .reduce((left, l) => left.replace(inside(low, l), ""), low)
          .replace(/\b(?:it|takes?|lasts?|about|around|for|is)\b/g, ""),
      )
    : isOnlyTimes(low, span, timesIn(low));
};
