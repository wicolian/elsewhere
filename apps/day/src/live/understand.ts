import type { Day } from "day-rules";
import { minuteOf } from "../../convex/minute";
import { byRules, hear, takeIn } from "../../convex/words/check";
import type { Found } from "../../convex/words/check";
import type { Mark } from "../pages/new/Words";

export type Understood = {
  day: Day;
  marks: Mark[];
  /** what was left out, and what was a guess, in the order of the text */
  notes: { says: string; guess: boolean }[];
  /** How many things are not on the day yet, because we could not read them. A model on the server may still add them. */
  missing: number;
};

/** A day with nothing in it but you. */
export const blank = (midnight: number): Day => ({
  minute: minuteOf(midnight, Date.now()),
  ...{ travel: 20, wrong: null, things: [], blocks: [] },
  people: [{ key: "you", name: "You", role: "you", side: "home", ink: 0 }],
});

/**
 * What these words make of a day, worked out in the browser while they are typed. The server takes the very same
 * steps, so the day that opens is the day you saw, and whatever a model makes of what is missing or was a guess.
 */
export function understand(text: string, before: Day): Understood {
  const reading = hear(before, text);
  const { found } = byRules(before, reading);
  const { day, unsure } = takeIn(before, { ...found, unsure: [] }, text);
  return {
    day,
    missing: reading.unsure.filter(({ kind }) => kind === "left out").length + unsure.length,
    marks: [
      ...reading.pieces.map(({ from, to, thing }): Mark => ({ from, to, is: thing ? "thing" : "wrong" })),
      ...reading.unsure.flatMap(({ from, to, kind }): Mark[] =>
        kind === "left out" ? [{ from, to, is: "unsure" }] : [],
      ),
    ],
    notes: [
      ...reading.unsure.map(({ says, kind }) => ({ says, guess: kind === "guessed" })),
      ...unsure.map((says) => ({ says, guess: false })),
      ...helpers(found).map((says) => ({ says, guess: false })),
    ],
  };
}

/** Whoever is in no thing of the day was named because they can help. Without a word about it nobody knows we heard that. */
function helpers({ people, things, busy, shock }: Found): string[] {
  const needed = [...things, ...(shock?.add ?? [])].flatMap(({ doer, with: others }) => [doer, ...others]);
  const isHelper = ({ key, role }: Found["people"][number]) =>
    role === "adult" && !needed.includes(key) && !shock?.blocks.some(({ who }) => who === key);
  return people.filter(isHelper).map(({ key, name }) => {
    const hours = busy.find(({ who }) => who === key)?.blocks.map(({ why }) => why) ?? [];
    return hours.join(" ") || `${name} can help.`;
  });
}
