// What a planner says out loud. What it did comes from the rules, word for word, so it never claims what it did not do.
import type { Change } from "day-rules";
import { ALOUD_CHARS, PITCH_CHARS } from "../sizes";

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

/** The same in one breath, for whoever has just answered the phone and sees the plan for the first time. */
export const pitchAloud = (changes: Said[]) =>
  `I have a plan. ${few(
    changes.map(({ says }) => says),
    PITCH_CHARS,
  )} Shall we?`;

/** What it has just done because somebody asked. */
export const doneAloud = (changes: Said[]) => `Done. ${briefly(changes)}`;
/** Something works, at another hour than they said. */
export const nearlyAloud = (changes: Said[]) => `That is as close as I can get. ${briefly(changes)}`;
const briefly = (changes: Said[]) =>
  few(
    changes.map(({ says }) => says),
    ALOUD_CHARS / 2,
  );

/** It tried, and this is what would go wrong. */
export const cantAloud = (problem: string | undefined) =>
  `I can’t make that work. ${problem ?? "Ask me for something else."}`;

const CLAIMS =
  /^(ok(ay)?|sure|done|all set|got it)\b|\bI(['’]ve| have|['’]ll| will| just)? (moved?|changed?|set|put|made|asked|told|sent|booked|cancell?ed|added|dropped)\b/i;
/** "What did you change?" is about the plan it made before, so there it may say what it did. */
const ABOUT_THE_PLAN = /^\W*(what|why|which|how|who|when|where)\b/i;
export const LOST = "I didn’t get that. Say what should change, such as “Lunch at 2”.";
/** What it says when it did nothing. null when that is nothing, or only that it did something: it is not believed. */
export function wordsAloud(text: string, asked: string): string | null {
  const plain = text
    .replace(/[*_`#]/g, "")
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
  if (!plain || (CLAIMS.test(plain) && !ABOUT_THE_PLAN.test(asked))) return null;
  if (plain.length <= ALOUD_CHARS) return plain;
  const cut = plain.slice(0, ALOUD_CHARS);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "));
  return end > 0 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(" "))}.`;
}
