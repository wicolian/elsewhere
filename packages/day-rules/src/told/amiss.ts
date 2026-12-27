import { literal } from "../literal.ts";
import { IS_DONE, isLeft } from "../read/collect.ts";
import { remarksIn, withoutRemarks } from "../read/remarks.ts";
import type { Span } from "../read/text.ts";
import { HOME } from "../types.ts";
import type { Day, Minute, Thing } from "../types.ts";
import { clock } from "../words.ts";
import { minuteIn, written } from "./told.ts";
import type { Told, ToldNews, ToldThing, ToldWish } from "./told.ts";
import { Words } from "./words.ts";

/** What is wrong with an answer, in a sentence for whoever gave it, and what is about to be left out because of it. */
export type Amiss = {
  /** quote: nobody said it. time: nobody said that hour. night: twelve hours off. key: the wrong key. half: something is missing. who: probably somebody else. hour: an hour that is in none of the times. same: a new time that is the old one. ride: a thing that may need the ride too. other: the words name another thing. about: nothing in the words says that it is this thing. fresh: a new time for something new. order: twelve hours off, going by what they said before and after. late: a whole day that is twelve hours off. unused: words left out. still: a trouble that changes nothing. */
  wrong:
    | "quote"
    | "time"
    | "night"
    | "key"
    | "half"
    | "fresh"
    | "order"
    | "late"
    | "who"
    | "same"
    | "ride"
    | "other"
    | "about"
    | "hour"
    | "unused"
    | "still";
  says: string;
  about: ToldThing | ToldNews | ToldWish | string;
};

const HALF_DAY = 12 * 60,
  DAY = 24 * 60,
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
  const isInDay = (name: string) => {
    const bare = bareName(name),
      keys = day.people.filter((one) => bareName(one.name) === bare).map(({ key }) => key);
    return (
      told.things.some(({ who, with: guests }) =>
        [who, ...(guests ?? [])].some((one) => one && bareName(one) === bare),
      ) || day.things.some((one) => [one.doer, ...one.with].some((key) => key && keys.includes(key)))
    );
  };
  const isOn = (key: string) => day.things.some((one) => one.key === key);
  const isPossible = possible(words, day);
  /** They gave a new hour, and this is another one. That something else ends just then is no excuse. */
  const isNotThatHour = ({ what, said, things }: ToldNews, at: Minute) => {
    if (what !== "newTime" || words.lengths().length) return false;
    const quote = new Words(said),
      old = (things ?? []).flatMap((key) => {
        const one = known.get(key);
        return (one && startOf(one)) ?? [];
      });
    const isNew = quote.clocks().some((one) => old.every((start) => (one.at - start) % HALF_DAY !== 0));
    // "They need me till 3" starts when it did.
    return isNew && !old.includes(at) && !words.hours().has(at % HALF_DAY);
  };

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
    if (isOn(thing.key) && !told.news.some(({ things }) => things?.includes(thing.key)))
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

  if (!isTrouble && isHalfADayLate(text, told.things))
    for (const thing of told.things)
      add(
        "late",
        thing,
        `Nobody said that this day goes on through the night. Does "${thing.title}" start twelve hours earlier?`,
      );
  for (const { thing, better } of outOfOrder(words, told.things))
    add(
      "order",
      thing,
      `They say "${thing.title}" in between things of another time of day. Is it at ${written(better)}?`,
    );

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
      const [key = ""] = news.things ?? [];
      if (isTrouble && day.things.length && !isOn(key) && told.things.some((one) => one.key === key))
        add(
          "fresh",
          news,
          `"${key}" is new. Which thing that was on the day already gets this time? Give the key of that one, and leave "${key}" out of things. If it is none of them, leave the news out.`,
        );
      // "I'm covering his shift from four" is a shift more, and yours stays where it is.
      const more = told.things.find(
        (one) => !isOn(one.key) && one.key !== key && from !== null && minuteIn(one.start) === from,
      );
      if (isTrouble && isOn(key) && more)
        add(
          "fresh",
          news,
          `"${more.key}" is new and starts then. Does "${key}" really move there too? If not, leave the news out.`,
        );
      const moved = day.things.find((one) => one.key === key) ?? told.things.find((one) => one.key === key);
      // "The car won't be ready until 6" is about the thing that brings it there. The code knows what to make of it.
      if (moved && isLeft(moved.title) && IS_DONE.test(news.said)) continue;
      if (moved && from !== null && from === startOf(moved) && !sharesAWord(moved.title, news.said))
        add(
          "same",
          news,
          `Is "${news.said}" about "${moved.title}"? It starts then already. If they name something else, that is a new thing with its own title and times, and not news.`,
        );
      else if (moved && !isSpokenOf(moved, news.said)) {
        const other = [...known.values()].find((one) => one !== moved && isSpokenOf(one, news.said));
        if (other)
          add(
            "other",
            news,
            `"${news.said}" is about "${other.title}", and not about "${moved.title}". Give the key of that one, or say with cannot who can't until when.`,
          );
        else if (!ABOUT_WORK.test(news.said) && !POINTS_BACK.test(news.said))
          add(
            "about",
            news,
            `Is "${news.said}" about "${moved.title}", which they do not name? If it is something of its own, put it in things with its own title and time, and leave this out of news.`,
          );
      }
      const over = until ?? from,
        ended = moved && minuteIn(typeof moved.end === "number" ? written(moved.end) : moved.end);
      if (
        moved &&
        over !== null &&
        ended &&
        over < ended &&
        (NOT_OVER.test(news.said) || LONGER.test(news.said))
      )
        add(
          "other",
          news,
          `"${moved.title}" goes on until ${clock(ended)} anyway. Which thing before it takes longer? Give the key of that one.`,
        );
      if (from === null && until === null)
        add("half", news, `newTime needs the new time in from, until or both.`);
    }
    // It names who it is about, and forgets them. "Maya is off sick too" would go missing without a word.
    if (isTrouble && news.what === "nothing" && !isYou(news.who) && isInDay(news.who!))
      add(
        "half",
        news,
        `"${news.who}" is on the day, and you say that "${news.said}" changes nothing. Can't they do what they do then? That is cannot. If it really changes nothing, leave who out.`,
      );
    if (news.what === "minding" && !news.with?.length)
      add("half", news, "minding needs with: who has to be looked after?");
    if (news.what === "cannot") {
      const someone = told.people.find(({ name }) =>
        new RegExp(`\\b${literal(name)}\\b`, "i").test(news.said),
      );
      if (
        !someone &&
        isYou(news.who) &&
        /\b(?:he|she|they)(?:['’](?:s|re)| is| are| has| have| can['’]?t)?\b/i.test(news.said) &&
        !/\b(?:i|me|i['’]?m|we|us|im)\b/i.test(news.said)
      )
        add(
          "who",
          news,
          `Who is meant in "${news.said}"? Put that name in who. It is not the person whose day it is.`,
        );
      if (someone && isYou(news.who) && !/\b(?:i|me|i['’]?m|we|us|im)\b/i.test(news.said))
        add("who", news, `Who can't, "${someone.name}" or the person whose day it is? Put that in who.`);
      else if (!isYou(news.who) && !isInDay(news.who!))
        add(
          "who",
          news,
          `"${news.who}" is in none of the things. Which one were they going to do or come to? Put them in its who or with. If there is none, leave it.`,
        );
    }
    if ((news.what === "off" || news.what === "noRide") && !news.things?.length)
      add("half", news, `${news.what} needs the keys of the things that cannot happen because of it.`);
    if (news.what === "noRide" && BY_CAR.test(news.said)) {
      const left = [...known.values()].filter(
        (one) => isAway(one) && !news.things?.includes(one.key) && (startOf(one) ?? DAY) >= day.minute,
      );
      if (left.length)
        add(
          "ride",
          news,
          `How do they get to ${left.map((one) => `"${one.key}"`).join(", ")}? If they would drive, add that to things too.`,
        );
    }
    if (news.what === "slower" && !news.minutes)
      add("half", news, "slower needs minutes: how long a way takes now.");
    if (news.what === "newTime" || news.what === "cannot")
      for (const at of [from, until])
        if (
          at !== null &&
          ((!isPossible(at) && !isHourOf(told, at)) || (at === from && isNotThatHour(news, at)))
        )
          add("time", news, `Nobody said ${clock(at)}. Where does it come from in "${news.said}"?`);
  }
  for (const wish of told.wishes ?? []) amissInWish(day, words, wish, known, isInDay, add);
  if (isTrouble)
    for (const thing of told.things)
      if (!isYou(thing.who) && !isOn(thing.key))
        add(
          "who",
          thing,
          `Does "${thing.who}" do "${thing.title}"? If they only want it, or are in it too, leave who out.`,
        );
  if (
    isTrouble &&
    !told.news.some(({ what }) => what !== "nothing") &&
    !told.things.length &&
    !told.wishes?.length &&
    !told.questions.length &&
    // "Our neighbour Beryl can sit with her from 11 until 1": now there is Beryl, and that changes a lot.
    !told.people.some(({ from, until }) => from || until)
  )
    add(
      "still",
      text,
      "They say that something went wrong, and you changed nothing. Say what it does to the day, or ask.",
    );

  // An hour that stands in no answer was overheard: "the theatre list till 6" with a start and nothing else.
  const taken = new Set(
    [
      ...told.things.flatMap(({ start, end, by }) => [start, end, by]),
      ...allNews(told).flatMap(({ from, until }) => [from, until]),
      ...told.people.flatMap(({ from, until }) => [from, until]),
      ...allWishes(told).flatMap(({ from, until }) => [from, until]),
    ].flatMap((at) => (minuteIn(at) === null ? [] : [minuteIn(at)! % HALF_DAY])),
  );
  for (const one of day.things) for (const at of [one.start, one.end]) taken.add(at % HALF_DAY);
  const titles = [...told.things, ...day.things].map(({ title }) => title).join(" ");
  // "Ok it's 9:30 and today has already gone wrong"
  const isTheClockNow = ({ from, to }: { from: number; to: number }) => {
    const hour = minuteIn(
      text
        .slice(from, to)
        .replace(".", ":")
        .replace(/^(\d+)$/, "$1:00"),
    );
    return (
      hour !== null &&
      Math.abs((hour % HALF_DAY) - (((day.minute % HALF_DAY) + HALF_DAY) % HALF_DAY)) <= 10 &&
      /\bit(?:['’]?s| is) (?:now |already |only )?$/i.test(text.slice(0, from))
    );
  };
  for (const { at, from, to } of words.clocks()) {
    const quote = text.slice(from, to);
    if (taken.has(at % HALF_DAY) || titles.includes(quote) || /^(?:the )?half to\b/i.test(quote)) continue;
    if (isTheClockNow({ from, to })) continue;
    const lengths = words.lengths();
    if (lengths.some((length) => taken.has((at + length) % HALF_DAY))) continue;
    const said = around(text, { from, to });
    add(
      "hour",
      said,
      `The ${quote} in "${said}" is in none of your times. Put it in as when something starts, or as when it ends.`,
    );
  }

  // "The garage tows it at eleven and I have to be at the house": that is somewhere to be, and not only news of a car.
  for (const said of text.split(/[.;!?\n](?!\d)/)) {
    if (!HAS_TO_BE_HOME.test(said)) continue;
    const hour = new Words(said).clocks()[0];
    if (!hour) continue;
    const isThere = [
      ...told.things,
      ...day.things.map(({ start, end }) => ({ start: written(start), end: written(end) })),
    ]
      .flatMap(({ start, end }) => [start, end])
      .some((at) => (minuteIn(at) ?? -1) % HALF_DAY === hour.at % HALF_DAY);
    if (!isThere && !told.questions.some(({ about }) => said.includes(about)))
      add(
        "hour",
        said.trim(),
        `They have to be at home for this at ${said.slice(hour.from, hour.to).replace(/^at /i, "")}: "${said.trim()}". Write it down as a thing of its own, at home, with that start.`,
      );
  }

  const used = [
    ...told.things,
    ...told.news,
    ...(told.wishes ?? []),
    ...told.questions.map(({ about }) => ({ said: about })),
  ].flatMap(({ said }) => words.spansOf(said));
  const isUsed = ({ from, to }: { from: number; to: number }) =>
    used.some((one) => one.from <= from && one.to >= to);
  // "My sister Nora is free until 2" is somebody who can help, and stands with the people.
  const help = told.people.flatMap(({ name, from, until }) =>
    words
      .spansOf(name.split(" ").at(-1)!)
      .map((span) => ({ ...span, hours: !!(from ?? until) }))
      .filter((span) => {
        const part = partAt(text, span);
        return HELPS.test(text.slice(part.from, part.to));
      }),
  );
  const isAbout = (part: { from: number; to: number }, needsHours: boolean) =>
    help.some((one) => one.from < part.to && one.to > part.from && (one.hours || !needsHours));
  // "Can't miss it" is about the thing before it, and the rules have heard that.
  const unremarked = withoutRemarks(text, told.things.length || told.news.length ? remarksIn(text) : []);
  const isRemark = ({ from, to }: { from: number; to: number }) => !unremarked.slice(from, to).trim();
  const left = new Map<string, string>();
  for (const span of [...words.numbers(), ...namesIn(text, told)])
    if (!isUsed(span) && !isRemark(span) && !isTheClockNow(span) && !isAbout(partAt(text, span), true))
      left.set(around(text, span), text.slice(span.from, span.to));
  for (const { said, ...span } of partsOf(text))
    if (
      !left.has(said) &&
      !isRemark(span) &&
      !isAbout(span, false) &&
      !used.some((one) => one.from < span.to && one.to > span.from)
    )
      left.set(said, said);
  for (const [said, what] of left)
    add("unused", said, `You did not use "${what}"${what === said ? "" : ` in "${said}"`}.`);
  return found;
}

/** They ask for something that nobody can tell what it is about, or for an hour that they did not say. */
function amissInWish(
  day: Day,
  words: Words,
  wish: ToldWish,
  known: ReadonlyMap<string, Thing | ToldThing>,
  isInDay: (name: string) => boolean,
  add: (wrong: Amiss["wrong"], about: ToldWish, says: string) => void,
) {
  const { what, said } = wish;
  if (!words.has(said)) add("quote", wish, `"${said}" is not in their words. Copy the words exactly.`);
  if (what === "spare") {
    const others = day.people.filter(({ role }) => role !== "you"),
      isThere = !isYou(wish.who) && (isOfDay(day, wish.who!) || isInDay(wish.who!));
    // "Not her again" could be anybody, unless there is only one person to ask.
    const isNamed = others.length < 2 || nameWords(day, wish.who).some((word) => words.has(word));
    if (!isThere || !isNamed)
      add(
        "key",
        wish,
        `Who is to be left alone in "${said}"? ${isThere ? `They do not name "${wish.who}".` : `"${wish.who ?? ""}" is not on the day.`} The people are: ${others.map(({ name }) => name).join(", ")}. If you can't tell which of them, leave the wish out and put these words in a question.`,
      );
  }
  if ((what === "keep" || what === "wait") && !known.has(wish.thing ?? ""))
    add(
      "key",
      wish,
      `Which thing is "${said}" about? Put its key in thing. Use one of: ${[...known.keys()].join(", ")}.`,
    );
  if (what !== "home" && what !== "free") return;
  const from = minuteIn(wish.from),
    until = minuteIn(wish.until);
  if (from === null || (until !== null && until <= from))
    return add(
      "half",
      wish,
      `${what} needs from, the time from which it holds, and until only after that. When they name no time, leave the wish out: an hour for themselves is a thing without a time.`,
    );
  // Nobody who wants to be home by nine means nine in the morning.
  if (
    from <= Math.max(day.minute, NIGHT) ||
    (what === "home" && from < HALF_DAY && !/\b\d*(?:am|a\.m|morning)\b/i.test(said))
  )
    return add(
      "night",
      wish,
      `${clock(from)} in "${said}" is over, or not what anybody means. Write "${written(from + HALF_DAY)}" and do not ask.`,
    );
  const isPossible = possible(words, day);
  for (const at of [from, until])
    if (at !== null && !isPossible(at) && !isPartOfDay(said, at))
      add("time", wish, `Nobody said ${clock(at)}. Where does it come from in "${said}"?`);
}
const isOfDay = (day: Day, name: string) =>
  day.people.some((one) => one.key === name || bareName(one.name) === bareName(name));
const nameWords = (day: Day, who: string | null | undefined) =>
  bareName(day.people.find(({ key }) => key === who)?.name ?? who ?? "")
    .split(" ")
    .filter((word) => word.length > 1);
/** "Keep my evening free" says no hour, and everybody knows about when that is. */
const isPartOfDay = (said: string, at: Minute) =>
  PARTS.some(([word, from, until]) => word.test(said) && at >= from && at <= until);
const PARTS: [RegExp, Minute, Minute][] = [
  [/\bmorning\b/i, 6 * 60, 12 * 60],
  [/\bafternoon\b/i, 12 * 60, 18 * 60],
  [/\b(?:evening|tonight|night|dinner)\b/i, 17 * 60, 24 * 60],
  [/\blunch/i, 12 * 60, 14 * 60],
];

const allNews = ({ news, questions }: Told) => [
  ...news,
  ...questions.flatMap(({ answers }) => answers.flatMap((one) => one.news ?? [])),
];
const allWishes = ({ wishes, questions }: Told) => [
  ...(wishes ?? []),
  ...questions.flatMap(({ answers }) => answers.flatMap((one) => one.wishes ?? [])),
];
const BY_CAR =
  /\b(?:car|van|truck|motorbike|scooter|driv\w*|licen[cs]e|ankle|foot|leg|wrist|get about|get around|tyre|tire|battery)\b/i;
/** Somewhere they have to go, and not the way itself. */
const isAway = (one: Thing | ToldThing) =>
  one.place !== "home" &&
  one.place !== "online" &&
  one.where !== HOME &&
  !("doer" in one ? one.doer !== "you" : !isYou(one.who)) &&
  !("state" in one && one.state !== "on");
const startOf = (one: Thing | ToldThing) =>
  "doer" in one ? one.start : (minuteIn(one.start) ?? minuteIn(one.by));
export const sharesAWord = (title: string, said: string) =>
  (title.toLowerCase().match(/[\p{L}]{4,}/gu) ?? []).some((word) => said.toLowerCase().includes(word));
/** Whether they name it, or where it is, or who is there. */
const isSpokenOf = ({ title, where, with: others }: Thing | ToldThing, said: string) =>
  sharesAWord([title, where ?? "", ...(others ?? [])].join(" "), said);
const HAS_TO_BE_HOME =
  /\b(?:(?:i|we) (?:have|need|got|['’]ve got|will have) to|(?:i|we)(?:['’]ll| will| must)|(?:i|we) gotta) be (?:at (?:the house|the flat|home)\b|home\b|in(?= (?:for|when|to let|between|at)\b| ?$))/i;
/** "Can you start at five" is about your shift, and "it starts at five now" about what they said before. */
const ABOUT_WORK =
    /\b(?:work|shift|start|stay|boss|manager|control|cover|finish|overrun\w*|out|done|get away|job|late)\b/i,
  POINTS_BACK = /\b(?:it|its|it['’]s|that|they|he|she|this)\b/i;
/** "I won't be out before three" is when it ends. */
export const NOT_OVER =
  /(?:\bnot|n['’]?t)\b[^.,]*\b(?:out|done|finish\w*|over|away|free|leave)\b[^.,]*\b(?:before|till?|until)\b/i;
const LONGER = /\b(?:overrun\w*|over ?running|running over|longer)\b/i;
const isYou = (name: string | null | undefined) => !name || /^(?:you|me|i|myself)$/i.test(name.trim());
export const bareName = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/^(?:my|your|our|the) /, "");

const HELPS =
  /\b(?:helps?|free|around|available|(?:can|could|might|will|would) (?:also )?(?:take|have|drive|do|mind|pick|help|watch|look|fetch|collect|cover|come|step))\b/i;

const OF_DAY =
  /\b\d*(?:am|a\.m|pm|p\.m|noon|midday|midnight|morning|afternoon|evening|tonight|night)\b|\b(?:1[3-9]|2[0-3])[:.h]?\d{2}\b|\b0\d/i;
/** "Bake 5 to 9, shop 9 to 2" from five in the evening on: then the shop is open at night, and nobody spoke of a night. */
function isHalfADayLate(text: string, things: readonly ToldThing[]) {
  const starts = things.flatMap((one) => minuteIn(one.start) ?? minuteIn(one.by) ?? []);
  return !OF_DAY.test(text) && starts.some((at) => at > DAY) && starts.every((at) => at >= HALF_DAY + NIGHT);
}
/** People tell a day from morning to evening. One time that is twelve hours off stands out. */
function outOfOrder(words: Words, things: readonly ToldThing[]) {
  const rows = things
    .flatMap((thing) => {
      const start = minuteIn(thing.start),
        at = words.spansOf(thing.said)[0]?.from;
      return start === null || at === undefined ? [] : [{ thing, start, at }];
    })
    .sort((a, b) => a.at - b.at);
  return rows.flatMap(({ thing, start }, i) => {
    const before = rows[i - 1]?.start ?? NIGHT,
      after = rows[i + 1]?.start ?? DAY,
      better = start < HALF_DAY ? start + HALF_DAY : start - HALF_DAY;
    const fits = (at: Minute) => at >= before && at <= after;
    return !OF_DAY.test(thing.said) && !fits(start) && fits(better) ? [{ thing, better }] : [];
  });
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
