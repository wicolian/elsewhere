import type { Minute, Thing } from "../types.ts";

const BACK = /\b(?:back|home|return)\b/i;
/** "The train", and not "no train" or "every train". */
const ONE = /\b(?:train|bus|coach|tram|ferry|boat|flight|plane)\b/,
  NONE = /\b(?:no|any|every|all|each|both)\b/;
const NO_NAME = new Set([
  "train",
  "bus",
  "coach",
  "tram",
  "ferry",
  "boat",
  "flight",
  "plane",
  "back",
  "home",
  "return",
  "the",
]);

/** Which of these rides is off: the one they name, by its hour, its town or the way back. One train is one train, and when nobody says which, the next one. */
export function whichRides(said: string, rides: Thing[], at: Minute | undefined): Thing[] {
  const back = BACK.test(said) ? rides.filter((t) => BACK.test(t.title)) : [],
    left = back.length ? back : rides;
  if (!ONE.test(said) || NONE.test(said) || left.length < 2) return left;
  const isNamed = (t: Thing) =>
    t.title
      .toLowerCase()
      .split(/[^\p{L}]+/u)
      .some((w) => w.length > 2 && !NO_NAME.has(w) && new RegExp(`\\b${w}\\b`).test(said));
  const inOrder = [...left].sort((a, b) => a.start - b.start);
  const one =
    inOrder.find((t) => t.start === at) ??
    inOrder.find(isNamed) ??
    (/\blast\b/.test(said) ? inOrder.at(-1) : inOrder[0]);
  return one ? [one] : left;
}
