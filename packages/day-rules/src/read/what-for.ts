// "Two hours late for what?" They say that something went wrong, and nothing in their day minds. Then most likely we missed
// what it is about, so nobody says that all is well before they have told us. One question, and every answer is a tap.
import { isAhead, problems, inThing } from "../problems.ts";
import type { Day, Thing } from "../types.ts";
import { clock, doThing, nameThing, upper } from "../words.ts";
import { read } from "./read.ts";
import type { Reading } from "./read.ts";
import { LATE } from "./sounds.ts";
import { lengthsIn, timesIn } from "./times.ts";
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
const IS_VISIT = /^When does the .+ come\?$/;
/** What happens on a screen minds this before anything else does. */
const NO_LINE = /\b(?:wi-?fi|internet|broadband|network)\b/i;
/** More of their words than this, and the question is longer than the answer. */
const LONG = 38;

/** What to ask. Null when a thing in the day does mind, when they said themselves that nothing does, and when nothing is left today. */
export function whatFor(before: Day, text: string): WhatFor | null {
  if (IS_NOTHING.test(text)) return null;
  const reading = read(text, { minute: before.minute, day: before });
  // "Let the repair man in": what it changes depends on when he comes, and that is asked already.
  if (reading.unsure.some(({ says }) => IS_VISIT.test(says))) return null;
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
  const near = nearTo(said),
    needsIt = (t: Thing) => Number(t.place === "online" && NO_LINE.test(said));
  const mine = day.things
    .filter((t) => t.state === "on" && isAhead(day, t) && inThing(t, "you") && t.start >= day.minute)
    // What it is in the way of comes first. Without an hour it is about the things you go to.
    .sort(
      (a, b) =>
        needsIt(b) - needsIt(a) ||
        near(a) - near(b) ||
        Number(isAway(b)) - Number(isAway(a)) ||
        a.start - b.start,
    );
  const minutes = LATE.test(said.toLowerCase()) ? [...lengthsIn(said.toLowerCase())][0]?.minutes : undefined;
  // An answer that would not be understood is no answer. So every one of them is read before it is offered.
  const isHeard = (words: string, hits: Thing) =>
    read(after(text, words), { minute: before.minute, day: before }).troubles.some(({ breaks }) =>
      breaks.includes(nameThing(hits)),
    );
  const without = (t: Thing) =>
    [`So I can't do ${nameThing(t)}`, `So I can't ${doThing(t) ?? `go to ${nameThing(t)}`}`].find((words) =>
      isHeard(words, t),
    );
  const yours = (minutes ? mine : mine.filter(without)).slice(0, 2).sort((a, b) => a.start - b.start);
  const [first] = yours;
  if (!first) return null;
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
        ...yours.map((t) => ({ says: naming(t), words: without(t)!, hits: null })),
        { says: "Nothing", words: NOTHING, hits: null },
      ];
  const answers = all.filter(({ words, hits }) => !hits || isHeard(words, hits));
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

/** How far a thing is from the hours they said it in: "locked myself out at 9.45", "the pipe burst this afternoon". */
function nearTo(said: string): (thing: Thing) => number {
  const [time] = timesIn(said.toLowerCase()),
    part = Object.entries(PARTS).find(([word]) => new RegExp(`\\b${word}\\b`, "i").test(said))?.[1];
  if (!time && !part) return () => 0;
  const spans = time
    ? [0, time.start.sure ? 0 : HALF_A_DAY].map((half): readonly [number, number] => {
        const from = time.start.minute + half;
        return [from, time.end ? Math.max(from, time.end.minute + half) : from];
      })
    : [part!];
  return ({ start, end }) => Math.min(...spans.map(([from, to]) => Math.max(0, start - to, from - end)));
}
const HALF_A_DAY = 12 * 60,
  PARTS: Record<string, readonly [from: number, to: number]> = {
    morning: [5 * 60, 12 * 60],
    afternoon: [12 * 60, 17 * 60],
    evening: [17 * 60, 24 * 60],
    tonight: [17 * 60, 24 * 60],
  };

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
