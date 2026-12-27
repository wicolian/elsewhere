// Two readers wrote down the same words, and neither of them is always the better one. Whoever left less of it out is right more
// often, and that can be counted without knowing what any of it means.
import type { Amiss } from "./amiss.ts";
import type { Told } from "./told.ts";
import { Words } from "./words.ts";

type Written = { told: Told; wrong: Amiss[] };

/** What a mistake that code can see weighs, in letters that nobody wrote down. */
const A_MISTAKE = 40,
  A_QUESTION = 25;

function lostIn(text: string, { told, wrong }: Written): number {
  const words = new Words(text),
    isHeard = new Set<number>();
  // "It changes nothing" is what a reader says who does not know what to do with it.
  const quotes = [
    ...told.things,
    ...told.news.filter(({ what }) => what !== "nothing"),
    ...(told.wishes ?? []),
  ];
  for (const { said } of quotes)
    for (const { from, to } of words.spansOf(said)) for (let at = from; at < to; at++) isHeard.add(at);
  const letters = [...text.matchAll(/[\p{L}\p{N}]/gu)].filter(({ index }) => !isHeard.has(index)).length;
  return letters + wrong.length * A_MISTAKE + told.questions.length * A_QUESTION;
}

/** The first one, unless the other one heard more. */
export const fullerOf = <One extends Written>(text: string, one: One, other: One): One =>
  lostIn(text, other) < lostIn(text, one) ? other : one;
