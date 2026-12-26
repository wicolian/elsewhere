// "Two hours late for what?" They say that something went wrong, and nothing in their day minds. Then most likely we missed
// what it is about, so nobody says that all is well before they have told us. One question, and every answer is a tap.
import { isAhead, problems, inThing } from "../problems.ts";
import type { Day, Thing } from "../types.ts";
import { clock, nameThing, upper } from "../words.ts";
import { read } from "./read.ts";
import type { Reading } from "./read.ts";
import { LATE } from "./sounds.ts";
import { lengthsIn } from "./times.ts";
import { isAway } from "./wrong-places.ts";
import type { Question } from "../told/told.ts";

export type WhatFor = {
  /** Their words for what went wrong. */
  about: string;
  says: string;
  /** `words`: the same answer as a sentence that goes after theirs. */
  answers: { says: string; words: string }[];
};

/** They answered already, and all is well. */
const NOTHING = "That changes nothing",
  IS_NOTHING = /\bchanges nothing\b/i;
/** More of their words than this, and the question is longer than the answer. */
const LONG = 38;

/** What to ask. Null when a thing in the day does mind, when they said themselves that nothing does, and when nothing is left today. */
export function whatFor(before: Day, text: string): WhatFor | null {
  if (IS_NOTHING.test(text)) return null;
  const reading = read(text, { minute: before.minute, day: before });
  return unheard(reading) ? askAbout(before, text, reading) : null;
}

/** Something went wrong, and it neither breaks nor moves nor adds anything. */
function unheard({ troubles, shock, day }: Reading): boolean {
  if (!troubles.length || troubles.some(({ breaks, adds }) => breaks.length || adds.length)) return false;
  if (
    shock &&
    (shock.add.length || shock.move.length || shock.stuck.length || shock.rides?.length || shock.gone?.length)
  )
    return false;
  return !problems(day).length;
}

function askAbout(before: Day, text: string, { day, troubles }: Reading): WhatFor | null {
  const [trouble] = troubles,
    said = text.slice(trouble!.from, trouble!.to).replace(/\s+/g, " ").trim();
  const yours = day.things
    .filter((t) => t.state === "on" && isAhead(day, t) && inThing(t, "you") && t.start >= day.minute)
    // What goes wrong on the way is about the things you go to.
    .sort((a, b) => Number(isAway(b)) - Number(isAway(a)) || a.start - b.start)
    .slice(0, 2)
    .sort((a, b) => a.start - b.start);
  const [first] = yours;
  if (!first) return null;
  const minutes = LATE.test(said.toLowerCase()) ? [...lengthsIn(said.toLowerCase())][0]?.minutes : undefined;
  const all = minutes
    ? [
        ...yours.map((t) => ({
          says: naming(t),
          words: `I will be ${minutes} minutes late for ${nameThing(t)}`,
          hits: t,
        })),
        {
          says: "Everything",
          words: `I can't be anywhere before ${clock(first.start + minutes)}`,
          hits: first,
        },
      ]
    : [
        ...yours.map((t) => ({ says: naming(t), words: `So I can't do ${nameThing(t)}`, hits: t })),
        { says: "Nothing", words: NOTHING, hits: null },
      ];
  // An answer that would not be understood is no answer. So every one of them is read before it is offered.
  const answers = all.filter(({ words, hits }) => {
    if (!hits) return true;
    const { troubles } = read(after(text, words), { minute: before.minute, day: before });
    return troubles.some(({ breaks }) => breaks.includes(nameThing(hits)));
  });
  if (answers.length < 2) return null;
  return {
    about: said,
    says: minutes
      ? `${upper(lengthOf(minutes))} late for what?`
      : said.length > LONG
        ? "What does that change?"
        : `What does “${said}” change?`,
    answers: answers.map(({ says, words }) => ({ says, words })),
  };
}

const naming = (thing: Thing) => upper(nameThing(thing));
const lengthOf = (minutes: number) => {
  const hours = minutes / 60;
  return minutes === 60
    ? "an hour"
    : hours > 1 && Number.isInteger(hours)
      ? `${NUMBERS[hours] ?? hours} hours`
      : `${minutes} minutes`;
};
const NUMBERS = ["", "one", "two", "three", "four", "five", "six"];

/** Their words with an answer after them. */
export const after = (text: string, words: string) => `${text.trim().replace(/[\s,.;!?]+$/, "")}. ${words}.`;

/** The same question about a day that is there already, with what every answer does to it. */
export function whatForIn(before: Day, now: Day, text: string): Question | null {
  if (problems(now).length) return null;
  const asked = whatFor(before, text);
  if (!asked) return null;
  return {
    key: "what-for",
    kind: "unclear",
    about: asked.about,
    thing: null,
    says: asked.says,
    answers: asked.answers.map(({ says, words }) => ({
      says,
      does: {
        shock: words === NOTHING ? null : read(`${words}.`, { minute: now.minute, day: now }).shock,
        loosen: null,
      },
    })),
  };
}
