import { literal } from "../literal.ts";
import type { Span } from "../read/text.ts";
import type { Day, Minute, Thing } from "../types.ts";
import { clock } from "../words.ts";
import { minuteIn } from "./told.ts";
import type { Told, ToldNews, ToldThing } from "./told.ts";
import { Words } from "./words.ts";

/** What is wrong with an answer, in a sentence for whoever gave it, and what is about to be left out because of it. */
export type Amiss = {
  /** quote: nobody said it. time: nobody said that hour. night: twelve hours off. key: the wrong key. half: something is missing. unused: words left out. still: a trouble that changes nothing. */
  wrong: "quote" | "time" | "night" | "key" | "half" | "unused" | "still";
  says: string;
  about: ToldThing | ToldNews | string;
};

const HALF_DAY = 12 * 60,
  /** Nobody means three in the night when they say three, unless they work nights. */
  NIGHT = 5 * 60,
  NIGHTS = /\b(?:am|a\.m|night|nights|flight|fly|airport|bake|baker|bakery|baking|early|dawn|market)\b/i;
/** Starts a sentence, or is a day or a month. Not somebody. */
const NO_NAME =
  /^(?:I|I'm|I've|I'll|My|The|A|An|And|But|Then|So|At|In|On|By|He|She|They|We|It|Its|It's|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December|Zoom|Teams|OK|Ok|AM|PM|TV|DIY)$/;

/**
 * Everything in an answer that the words do not bear out, and everything in the words that the answer leaves out. Code can
 * check that much without understanding a word: each number and each name was used, and each quote and each hour is there.
 */
export function amiss(day: Day, text: string, told: Told, isTrouble: boolean): Amiss[] {
  const words = new Words(text),
    found: Amiss[] = [];
  const add = (wrong: Amiss["wrong"], about: Amiss["about"], says: string) =>
    found.push({ wrong, about, says });
  const known = new Map<string, Thing | ToldThing>([
    ...day.things.map((one) => [one.key, one] as const),
    ...told.things.map((one) => [one.key, one] as const),
  ]);
  const isPossible = possible(words, day);

  for (const thing of told.things) {
    const start = minuteIn(thing.start),
      end = minuteIn(thing.end);
    if (!words.has(thing.said))
      add(
        "quote",
        thing,
        `"${thing.said}" is not in their words. Copy the words "${thing.title}" comes from exactly.`,
      );
    if (thing.start && start === null) add("time", thing, `"${thing.start}" is no time. Write 14:30.`);
    if (day.things.some(({ key }) => key === thing.key))
      add(
        "key",
        thing,
        `"${thing.key}" is on the day already. Leave it out, or say in news what happened to it.`,
      );
    for (const at of [start, end, minuteIn(thing.by)])
      if (at !== null && !isPossible(at))
        add("time", thing, `Nobody said ${clock(at)}. Where does it come from for "${thing.title}"?`);
    if (start !== null && start < NIGHT && !NIGHTS.test(text))
      add(
        "night",
        thing,
        `"${thing.title}" at ${clock(start)} is in the middle of the night. Is it ${twelveLater(start)}?`,
      );
  }

  for (const news of told.news) {
    if (!words.has(news.said))
      add("quote", news, `"${news.said}" is not in their words. Copy the words exactly.`);
    for (const key of news.things ?? [])
      if (!known.has(key))
        add("key", news, `There is no thing "${key}". Use one of: ${[...known.keys()].join(", ")}.`);
    const from = minuteIn(news.from),
      until = minuteIn(news.until);
    if (news.what === "newTime") {
      if (news.things?.length !== 1) add("half", news, "newTime is about exactly one thing. Give its key.");
      if (from === null && until === null)
        add("half", news, `newTime needs the new time in from, until or both.`);
    }
    if ((news.what === "off" || news.what === "noRide") && !news.things?.length)
      add("half", news, `${news.what} needs the keys of the things that cannot happen because of it.`);
    if (news.what === "slower" && !news.minutes)
      add("half", news, "slower needs minutes: how long a way takes now.");
    if (news.what === "newTime" || news.what === "cannot")
      for (const at of [from, until])
        if (at !== null && !isPossible(at) && !isHourOf(told, at))
          add("time", news, `Nobody said ${clock(at)}. Where does it come from in "${news.said}"?`);
  }
  if (
    isTrouble &&
    !told.news.some(({ what }) => what !== "nothing") &&
    !told.things.length &&
    !told.questions.length
  )
    add(
      "still",
      text,
      "They say that something went wrong, and you changed nothing. Say what it does to the day, or ask.",
    );

  const used = [
    ...told.things,
    ...told.news,
    ...told.questions.map(({ about }) => ({ said: about })),
  ].flatMap(({ said }) => words.spansOf(said));
  const isUsed = ({ from, to }: { from: number; to: number }) =>
    used.some((one) => one.from <= from && one.to >= to);
  // "My sister Nora is free until 2" is somebody who can help, and stands with the people.
  const help = told.people.flatMap(({ name, from, until }) =>
    words.spansOf(name.split(" ").at(-1)!).map((span) => ({ ...span, hours: !!(from ?? until) })),
  );
  const isAbout = (part: { from: number; to: number }, needsHours: boolean) =>
    help.some((one) => one.from < part.to && one.to > part.from && (one.hours || !needsHours));
  const left = new Map<string, string>();
  for (const span of [...words.numbers(), ...namesIn(text, told)])
    if (!isUsed(span) && !isAbout(partAt(text, span), true))
      left.set(around(text, span), text.slice(span.from, span.to));
  for (const { said, ...span } of partsOf(text))
    if (
      !left.has(said) &&
      !isAbout(span, false) &&
      !used.some((one) => one.from < span.to && one.to > span.from)
    )
      left.set(said, said);
  for (const [said, what] of left)
    add("unused", said, `You did not use "${what}"${what === said ? "" : ` in "${said}"`}.`);
  return found;
}

const twelveLater = (at: Minute) => clock(at + HALF_DAY);

/** An hour somebody said, or one that follows from it: "an hour late", "for 45 minutes", "in half an hour". */
function possible(words: Words, day: Day) {
  const said = words.hours(),
    lengths = [0, ...words.lengths()];
  const from = new Set([
    ...said,
    ...[Math.max(day.minute, 0), ...day.things.flatMap(({ start, end }) => [start, end])].map(
      (at) => at % HALF_DAY,
    ),
  ]);
  const is = (at: number) => from.has(((at % HALF_DAY) + HALF_DAY) % HALF_DAY);
  return (at: Minute) =>
    lengths.some((a) => is(at - a) || is(at + a)) ||
    // Midnight, and the end of the working day, when they say "the rest of the day".
    at % HALF_DAY === 0;
}
const isHourOf = ({ things }: Told, at: Minute) =>
  things.some(({ start, end }) => minuteIn(start) === at || minuteIn(end) === at);

/** Names with a capital in the middle of a sentence, and everybody the answer names. */
function namesIn(text: string, told: Told) {
  const isLoud = text === text.toUpperCase();
  const found = isLoud
    ? []
    : [...text.matchAll(/(?<=[\p{Ll}\d,&] )\p{Lu}[\p{Ll}][\p{L}'-]*/gu)].filter(
        ([name]) => !NO_NAME.test(name),
      );
  const helpers = new Set(told.people.map(({ name }) => name.toLowerCase()));
  return found
    .map((m) => ({
      from: m.index,
      to: m.index + m[0].replace(/['’]s$/, "").length,
      name: m[0].replace(/['’]s$/, ""),
    }))
    .filter(
      ({ name }) => ![...helpers].some((one) => new RegExp(`\\b${literal(name.toLowerCase())}\\b`).test(one)),
    );
}

/** Everything between two commas or full stops that says something. "Please help", "ugh" and "that's all" do not. */
const partsOf = (text: string) =>
  [...text.matchAll(/(?:[^,;\n.!?]|[.!?](?!\s|$))+/g)]
    .map((m) => ({ from: m.index, to: m.index + m[0].length, said: m[0].trim() }))
    .filter(({ said }) => (said.match(/[\p{L}\d]{4,}/gu) ?? []).length >= 2 && !SMALL_TALK.test(said));
const SMALL_TALK =
  /^(?:please|help|ugh|thanks|thank you|hi|hello|so|ok|okay|what (?:do|can|should|now)|how (?:do|can|should)|i don['’]t know what|busy day|long day|that['’]?s (?:all|it|my day))\b/i;

/** From one comma or full stop to the next. */
function partAt(text: string, { from, to }: Span): Span {
  const cuts = [...text.matchAll(/[,;\n]|[.!?](?=\s|$)/g)].map(({ index }) => index);
  return {
    from: (cuts.findLast((at) => at < from) ?? -1) + 1,
    to: cuts.find((at) => at >= to) ?? text.length,
  };
}
/** The words around a place in the text. */
export function around(text: string, span: Span): string {
  const { from, to } = partAt(text, span);
  return text.slice(from, to).trim();
}
