// While somebody types, the page shows what the rules make of it, and that is the day they press the button for. So whoever
// reads the same words once more only gets a say in what the page left open: what the rules asked about, or were guessing.
import type { Reading } from "../read/read.ts";
import type { Span } from "../read/text.ts";
import { bareName } from "./amiss.ts";
import type { Amiss } from "./amiss.ts";
import type { Told, ToldNews, ToldThing } from "./told.ts";
import { Words } from "./words.ts";

const meet = (a: Span, b: Span) => Math.max(0, Math.min(a.to, b.to) - Math.max(a.from, b.from));

/** The parts of the words that the page did not claim to have understood. */
export const openIn = ({ unsure, troubles }: Reading): Span[] => [
  ...unsure.filter(({ kind }) => kind === "left out"),
  ...troubles.filter(({ acts, isWayGuessed }) => !acts || isWayGuessed),
];

export type Beside = {
  told: Told;
  wrong: Amiss[];
  /** Which of the open parts it had something to say about. */ read: Span[];
};

/** What is left of an answer next to what the rules read, with the keys that the things have there. */
export function besideRules(text: string, told: Told, wrong: readonly Amiss[], reading: Reading): Beside {
  const words = new Words(text),
    open = openIn(reading),
    known = reading.pieces.filter((piece) => !open.some((one) => meet(one, piece)));
  const spansOf = (said: string) => words.spansOf(said);
  const overlap = (said: string, all: readonly Span[]) =>
    Math.max(0, ...spansOf(said).map((span) => all.reduce((sum, one) => sum + meet(span, one), 0)));
  /** More about what is open than about what is there already. */
  const isOpen = (said: string) => overlap(said, open) > overlap(said, known);

  const keys = new Map<string, string>();
  const things = told.things.flatMap((thing): ToldThing[] => {
    if (isOpen(thing.said)) {
      const key = `more-${thing.key}`;
      keys.set(thing.key, key);
      return [{ ...thing, key }];
    }
    const [there] = known
      .filter((piece) => piece.thing !== null)
      .map((piece) => ({ key: piece.thing!, shared: overlap(thing.said, [piece]) }))
      .filter(({ shared }) => shared > 0)
      .sort((a, b) => b.shared - a.shared);
    if (there) keys.set(thing.key, there.key);
    return [];
  });
  /** What was wrong with an answer is still wrong with what is left of it. */
  const now = new Map<Amiss["about"], Amiss["about"]>(
    told.things.flatMap((old) => {
      const kept = things.find(({ key }) => key === `more-${old.key}`);
      return kept ? [[old, kept] as const] : [];
    }),
  );
  const rekeyed = (all: string[] | null | undefined) => all?.map((key) => keys.get(key) ?? key) ?? null;
  const renewed = (one: ToldNews): ToldNews => ({ ...one, things: rekeyed(one.things) });
  const news = told.news.flatMap((one) => {
    if (!isOpen(one.said)) return [];
    const kept = renewed(one);
    now.set(one, kept);
    return [kept];
  });
  const wishes = (told.wishes ?? []).flatMap((one) => {
    if (!isOpen(one.said)) return [];
    const kept = { ...one, thing: one.thing ? (keys.get(one.thing) ?? one.thing) : one.thing };
    now.set(one, kept);
    return [kept];
  });
  const questions = told.questions.flatMap((one) =>
    isOpen(one.about)
      ? [
          {
            ...one,
            answers: one.answers.map((answer) => ({ ...answer, news: answer.news?.map(renewed) ?? null })),
          },
        ]
      : [],
  );
  const named = [...things, ...news].flatMap(({ who, with: guests }) => [who, ...(guests ?? [])]);
  const people = told.people.filter(
    ({ name }) =>
      named.some((one) => one && bareName(one) === bareName(name)) ||
      open.some((one) => new Words(text.slice(one.from, one.to)).has(name)),
  );
  const said = [
    ...[...things, ...news, ...wishes].map((one) => one.said),
    ...questions.map(({ about }) => about),
  ].flatMap(spansOf);
  return {
    told: { people, things, news, wishes, questions },
    wrong: wrong.flatMap((one) => {
      if (typeof one.about === "string") return isOpen(one.about) ? [one] : [];
      const about = now.get(one.about);
      return about ? [{ ...one, about }] : [];
    }),
    read: open.filter((one) => said.some((span) => meet(one, span))),
  };
}

/** Something broke, somebody is ill, or it does not come. What nobody can plan away is still said, when it is one of these. */
const MISHAP =
    /\b(?:broken?|broke|ill|sick|fever|temperature|chicken ?pox|cancel\w*|(?:won|doesn|didn|can|couldn)['’]?t|cannot|lost|locked|stolen|strike|flat|dead|died|down|leak\w*|flood\w*|closed|late|delayed|overslept|stuck|hurt|injured|ankle|no.?show|let (?:me|us) down|bailed|quit)\b/i,
  ABOUT_ME = /^\s*(?:i|i['’]?m|im|we)\b/i;
/**
 * Which of the open parts are no trouble any more once somebody has read the whole day: an errand that is on it now, or how
 * things are. "Works till 4" is nothing to solve. `acts`: the news did something about it.
 */
export function noTrouble(
  text: string,
  told: Told,
  { troubles }: Reading,
): { says: string; acts: boolean }[] {
  const words = new Words(text);
  const isIn = (one: Span, said: string) => words.spansOf(said).some((span) => meet(span, one) > 0);
  return troubles.flatMap((one) => {
    const says = text.slice(one.from, one.to),
      acts = told.news.some(({ what, said }) => what !== "nothing" && isIn(one, said));
    const isPlanned = told.things.some(({ said }) => isIn(one, said));
    return acts || isPlanned || !MISHAP.test(says) || ABOUT_ME.test(says) ? [{ says, acts }] : [];
  });
}
