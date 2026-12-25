import { read, type Day } from "day-rules";
import { byRules, takeIn } from "../../convex/reading";
import type { Mark } from "../pages/new/Words";

export type Understood = {
  day: Day;
  marks: Mark[];
  /** what was left out, and what was a guess, in the order of the text */
  notes: { says: string; guess: boolean }[];
};

/** A day with nothing in it but you. */
export const blank = (midnight: number): Day => ({
  minute: Math.floor((Date.now() - midnight) / 60_000),
  ...{ travel: 20, wrong: null, things: [], blocks: [] },
  people: [{ key: "you", name: "You", role: "you", side: "home", ink: 0 }],
});

/**
 * What these words make of a day, worked out in the browser while they are typed. The server takes the very same two
 * steps, so the day that opens is the day you saw.
 */
export function understand(text: string, before: Day): Understood {
  const reading = read(text, { minute: before.minute, day: before });
  const { found } = byRules(before, reading);
  const { day, unsure } = takeIn(before, { ...found, unsure: [] });
  return {
    day,
    marks: [
      ...reading.pieces.map(({ from, to, thing }): Mark => ({ from, to, is: thing ? "thing" : "wrong" })),
      ...reading.unsure.flatMap(({ from, to, kind }): Mark[] =>
        kind === "left out" ? [{ from, to, is: "unsure" }] : [],
      ),
    ],
    notes: [
      ...reading.unsure.map(({ says, kind }) => ({ says, guess: kind === "guessed" })),
      ...unsure.map((says) => ({ says, guess: false })),
    ],
  };
}
