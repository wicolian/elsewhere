// What a planner says out loud. What it did comes from the rules, word for word, so it never claims what it did not do.
import type { Change } from "day-rules";
import { ALOUD_CHARS } from "../sizes";

type Said = Pick<Change, "says">;

/** As many whole sentences as fit, and how many more there are. */
function few(sentences: string[], room: number): string {
  const fit: string[] = [];
  for (const one of sentences) {
    if (fit.length && fit.join(" ").length + one.length + 1 > room) break;
    fit.push(one);
  }
  const left = sentences.length - fit.length;
  return [...fit, ...(left ? [`And ${left} more ${left === 1 ? "change" : "changes"}.`] : [])].join(" ");
}

/** A whole plan. */
export const planAloud = (name: string, changes: Said[]) =>
  `${name}. ${few(
    changes.map(({ says }) => says),
    ALOUD_CHARS,
  )}`;

/** What it has just done because somebody asked. */
export const doneAloud = (changes: Said[]) =>
  `Done. ${few(
    changes.map(({ says }) => says),
    ALOUD_CHARS / 2,
  )}`;

/** It tried, and this is what would go wrong. */
export const cantAloud = (problem: string | undefined) =>
  `I can’t make that work. ${problem ?? "Ask me for something else."}`;

const CLAIMS =
  /^(ok(ay)?|sure|done|all set|got it)\b|\bI(['’]ve| have|['’]ll| will| just)? (moved?|changed?|set|put|made|asked|told|sent|booked|cancell?ed|added|dropped)\b/i;
/** What it says when it did nothing. A model that only says it did something is not believed. */
export function wordsAloud(text: string): string {
  const plain = text
    .replace(/[*_`#]/g, "")
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
  if (!plain || CLAIMS.test(plain)) return "I didn’t get that. Say what should change, such as “Lunch at 2”.";
  if (plain.length <= ALOUD_CHARS) return plain;
  const cut = plain.slice(0, ALOUD_CHARS);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "));
  return end > 0 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(" "))}.`;
}
