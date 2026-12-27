import { sayHurt, upper, whatFor, type Day, type WhatFor } from "day-rules";
import { minuteOf } from "../../convex/minute";
import { byRules, hear, takeIn } from "../../convex/words/check";
import type { Found } from "../../convex/words/check";
import { isPicked, type Length } from "../pages/new/edits";
import type { Mark } from "../pages/new/Words";

export type Understood = {
  day: Day;
  /** The same without what is only a guess and may be read another way later: never more goes wrong here than on the day they get. */
  shown: Day;
  marks: Mark[];
  /** How many parts of the text are in no thing yet. The server reads them again, so there may be more to the day. */
  open: number;
  /** what was left out, and what was a guess, in the order of the text */
  notes: { says: string; guess: boolean }[];
  /** everything that went wrong, each in their own words, with what it does */
  troubles: { from: number; to: number; does: string; acts: boolean }[];
  /** They told us what went wrong, and there is no day yet that it goes wrong with. */
  needsMore: boolean;
  /** It went wrong and nothing in their day minds, so what is it about? Asked before the day is built. */
  ask: WhatFor | null;
  /** how long things take where they can still say so, by the key of the thing */
  lengths: Record<string, Length>;
};

/** With this many things or fewer there is probably more to the day. */
export const FEW = 2;
/** "Dentist is moved to 1" is a dentist at 1, and still news. */
const MOVED = /\b(?:moved|rescheduled|pushed|postponed|shifted|brought forward)\b/i;

export const LATER = "read properly when you build your day",
  NOT_READ = /^What (?:should I do with|does) /;

/** A day with nothing in it but you. */
export const blank = (midnight: number): Day => ({
  minute: minuteOf(midnight, Date.now()),
  ...{ travel: 20, wrong: null, things: [], blocks: [] },
  people: [{ key: "you", name: "You", role: "you", side: "home", ink: 0 }],
});

/**
 * What these words make of a day, worked out in the browser while they are typed. The server takes the very same
 * steps, so the day that opens is the day you saw. `isReadAgain`: a model reads it once more on the way, and that knows more
 * than the rules do. So what they are not sure of is not told as if it were so.
 */
export function understand(text: string, before: Day, isReadAgain = false): Understood {
  const reading = hear(before, text);
  const { found } = byRules(before, reading);
  const { day, unsure } = takeIn(before, { ...found, unsure: [] }, text);
  const isTrouble = (one: { from: number; to: number }) =>
    reading.troubles.some(({ from, to }) => one.from < to && one.to > from);
  // A trouble that nobody can mend has a tag that says so. That is no question as well.
  const open = reading.unsure.filter((one) => one.kind === "left out" && !isTrouble(one));
  const n = day.things.length,
    { troubles } = reading;
  const isNewsOnly = n
    ? n <= FEW && (troubles.some(({ acts }) => !acts) || (n === 1 && !troubles.length && MOVED.test(text)))
    : troubles.length > 0;
  const ways = troubles.filter(({ way }) => way !== null),
    isWayGuessed = isReadAgain && ways.length > 0 && ways.every((one) => one.isWayGuessed);
  const later = (one: { from: number; to: number }) =>
    `“${text.slice(one.from, one.to).replace(/\s+/g, " ")}” is ${LATER}.`;
  const needsMore = isNewsOnly && !open.length && !unsure.length,
    ask = n && troubles.length && !needsMore ? whatFor(before, text) : null;
  return {
    day,
    ask,
    shown: isWayGuessed ? { ...day, travel: reading.day.travel } : day,
    // What they said and nobody understood is asked about first.
    needsMore,
    open: open.length + unsure.length,
    marks: [
      ...reading.pieces.map(({ from, to, thing }): Mark => ({ from, to, is: thing ? "thing" : "wrong" })),
      ...reading.troubles.map(({ from, to }): Mark => ({ from, to, is: "wrong" })),
      ...open.map(({ from, to }): Mark => ({ from, to, is: "unsure" })),
    ],
    notes: [
      ...reading.unsure.flatMap((one) =>
        one.kind === "guessed" || open.includes(one)
          ? [
              {
                // An hour is worth asking for. What we could not read at all is not.
                says: isReadAgain && NOT_READ.test(one.says) ? later(one) : one.says,
                guess: one.kind === "guessed",
              },
            ]
          : [],
      ),
      ...unsure.map((says) => ({ says, guess: false })),
      ...helpers(found).map((says) => ({ says, guess: false })),
    ],
    troubles: reading.troubles.map(({ from, to, ...hurt }) => ({
      ...{ from, to, acts: hurt.acts },
      does: isReadAgain && !hurt.acts ? upper(LATER) : sayHurt(hurt),
    })),
    lengths: Object.fromEntries(
      reading.pieces.flatMap(({ from, to, thing, guessed }) => {
        const isGuessed = guessed.includes("end");
        return thing && (isGuessed || isPicked(text.slice(from, to)))
          ? [[thing, { from, to, guessed: isGuessed }]]
          : [];
      }),
    ),
  };
}

/**
 * What to show of it while somebody still types and a model reads it properly later: only what is certain. Half a sentence in red
 * looks like a mistake of theirs, and it is none.
 */
export function certain({ marks, notes, troubles, open, ask: _, ...rest }: Understood) {
  // A question about half a sentence is not worth an answer: "What time is the Both?"
  const isLater = ({ says }: { says: string }) => says.endsWith("?") || says.toLowerCase().includes(LATER),
    sure = troubles.filter(({ acts }) => acts);
  const isSure = ({ is, from, to }: Mark) =>
    is === "thing" ||
    (is === "wrong" && !troubles.some((one) => !one.acts && one.from < to && one.to > from));
  /** Whether anything of it is left for later. */
  const isLeft = open > 0 || sure.length < troubles.length || notes.some(isLater);
  return {
    ...rest,
    marks: marks.filter(isSure),
    // "You gave no time for the Discovered": whoever reads it properly knows that it is no thing at all.
    notes: isLeft ? [] : notes,
    troubles: sure,
    open: 0,
    ask: null,
    isLater: isLeft,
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
