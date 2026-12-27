// "Can the dentist be at 3? And who has Leo then?" The things nearly everybody says to a planner, read without a model. Here it
// is worse to take something for what it is not than to miss it: whatever is not plain goes to the model.
import { clock, hourNotIn, inside, nameOf, nameThing, originOf, upper } from "day-rules";
import type { Day, Minute, Pull, Thing } from "day-rules";

const HALF_A_DAY = 720;
export const flat = (text: string) => text.toLowerCase().replace(/[’‘`´]/g, "'");
const wordsOf = (text: string): string[] =>
  flat(text)
    .replace(/(?<=\p{L})-(?=\p{L})/gu, "")
    .match(/[\p{L}\d:.']*[\p{L}\d]/gu) ?? [];
const SMALL = new Set("the a an my our your with for of to at in on up off and".split(" "));

/** A title said in short: "the pitch" is the big pitch, and "the swim" is swimming with Leo. */
const isSaid = (word: string, words: string[]) =>
  words.some(
    (one) =>
      one === word ||
      one === word.replace(/'s$/, "") ||
      (one.length > 3 && word.length > 3 && (one.startsWith(word) || word.startsWith(one))),
  );
const titleWords = (thing: Thing) => wordsOf(thing.title).filter((word) => !SMALL.has(word));
const isName = (day: Day, word: string) =>
  day.people.some(({ name, role }) => role !== "desk" && wordsOf(name).includes(word.replace(/'s$/, "")));

/** Every thing they may mean, best first. "Dad" alone is a person, and not lunch with him. */
export function thingsIn(day: Day, text: string): Thing[] {
  const words = wordsOf(text);
  const found = day.things.flatMap((thing) => {
    const said = titleWords(thing).filter((word) => isSaid(word, words));
    return said.some((word) => !isName(day, word)) ? [{ thing, fits: said.length }] : [];
  });
  const most = Math.max(...found.map(({ fits }) => fits));
  return found.filter(({ fits }) => fits === most).map(({ thing }) => thing);
}

const ASKS =
    /^(?:(?:and|but|so|then|wait|hey|hi|sorry|please|ok|okay|hmm|well),? )*(?:who|whom|whose|what|when|where|how|why|which|is|are|am i|was|were|does|do(?! (?:not|it|this|that)\b| (?:the|my|our) [^?]*$)|did|will|have (?:you|they|we|i)|has|should i|any (?:reason|idea)|explain|tell me (?:why|what|who|when|where|how|about)|(?:can|could|would) you (?:tell|explain|say|show)|i (?:don't|do not|can't) (?:understand|get|see|know) (?:why|what|who|when|where|how)|i wonder)(?!\p{L})/iu,
  /** "The swim is off, why?" */
  ASKS_LAST = /(?:^|[\s,])(?:why|how come|what happened|what for)\W*$/i,
  /** "You dropped the swim?", "so no lunch with Dad then?" */
  IS_SURPRISED =
    /^(?:(?:and|but|wait),? )*(?:(?:so,? )?you (?!can|could|should)|so,? (?!can|could|should|let|move|put|make|what)).*\?\W*$|\b(?:right|correct)\?\W*$/i;
/** What they want done, and what they want to know. */
export function split(text: string): { wants: string; asks: string } {
  const parts = text
    .split(/(?<=[?!;])\s*|(?<=\.)\s+|,?\s+(?=(?:and|but) (?:who|what|when|where|how|why|which)\b)/i)
    .filter((part) => /[\p{L}\d]/u.test(part));
  const isAsked = (part: string) =>
    [ASKS, ASKS_LAST, IS_SURPRISED].some((one) => one.test(part.trim().replace(/’/g, "'")));
  const [wants, asks] = [parts.filter((part) => !isAsked(part)), parts.filter(isAsked)];
  return { wants: wants.join(" ").trim(), asks: asks.join(" ").trim() };
}

/** Said around a wish, and no part of it. */
const AROUND = new Set(
  (
    "can could you we i i'd please pls move put push shift change set make do have take be the my our a an to at for it that of " +
    "start happen instead maybe just ok okay hey hi and but then is possible like want need let let's lets with today should around about"
  ).split(" "),
);
const TIME =
  /^(?:\d{1,2}(?:[:.]\d\d)?(?:am|pm|a\.m|p\.m)?|am|pm|a\.m|p\.m|o'clock|noon|half|quarter|past|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)$/;
const SURE = /\d\s*[ap]\.?m\b|\b(?:noon|morning|evening|tonight)\b|\b(?:1[3-9]|2[0-3])[:.]\d\d\b/i;

/** One thing and what should become of it. `at`: the hour, when they said one. */
export type Wish = {
  thing: Thing;
  how: "at" | "later" | "earlier" | "wait" | "online" | "home" | "off";
  at?: Minute;
  /** The other parts of it, when somebody else does some of it: all of them are called off. */
  parts?: Thing[];
};

/** Every way of saying what should become of a thing, but for the hour. */
export const HOWS: [Wish["how"], RegExp][] = [
  ["wait", /\b(?:(?:on )?another day|some other day|tomorrow|next week|not today|postpone)\b/],
  ["off", /\b(?:cancel|skip|drop|scrap|call off|get rid of|remove|forget(?: about)?|no)\b/],
  ["home", /\bat home\b/],
  ["online", /\b(?:online|(?:on|by|as|over|via) (?:a )?(?:video(?: call)?|phone|zoom))\b/],
  ["later", /\b(?:(?:a )?(?:bit|little) )?later\b/],
  ["earlier", /\b(?:(?:a )?(?:bit|little) )?(?:earlier|sooner)\b/],
];

/** What they ask, when every word of it is plain. null: somebody has to think about it. */
export function plainly(day: Day, text: string): Wish | null {
  const [thing, ...parts] = thingsIn(day, text);
  const how = HOWS.filter(([, said]) => said.test(flat(text)));
  const isWhole = how[0]?.[0] === "off" || how[0]?.[0] === "wait";
  if (
    !thing ||
    (parts.length && !(isWhole && parts.every((one) => originOf(one.key) === originOf(thing.key))))
  )
    return null;
  if (how.length > 1) return null;
  const at = hourIn(day, thing, text);
  if ((at === null) === !how.length) return null;
  const title = titleWords(thing);
  const rest = wordsOf(how[0] ? flat(text).replace(how[0][1], " ") : text).filter(
    (word) => !AROUND.has(word) && !isSaid(word, title) && !(at !== null && TIME.test(word)),
  );
  if (rest.length) return null;
  if (at !== null) return { thing, how: "at", at };
  return { thing, how: how[0]![0], ...(parts.length ? { parts } : {}) };
}

const KEEPS = /\b(?:keep|leave)\b/;
/** "Keep the haircut at 11", and it is at 11. */
export function isKept(day: Day, text: string): boolean {
  if (!KEEPS.test(flat(text))) return false;
  const wish = plainly(day, flat(text).replace(KEEPS, " "));
  return wish?.how === "at" && wish.thing.state === "on" && wish.thing.start === wish.at;
}

const TAKES_ONE =
  /^(?:(?:i|we)(?:'ll| will| can| could)? )?(?:just )?(?:take|get|book|order) (?:a |an |the )?(?:taxi|cab|uber|ola)s?\W*$/;
/** "I will take a taxi", and in this plan they do, wherever they need one. */
export const isTaken = ({ things }: Day, text: string) =>
  TAKES_ONE.test(flat(text).trim()) &&
  things.some(({ state, ride }) => state === "on" && ride === "taxi") &&
  !things.some(({ state, stuck }) => state === "on" && stuck);

/** "Move it to 3" is about when it starts, and a quarter to 3 and 1 to 3 are not. */
const MOVED_TO =
  /(?<!\b(?:quarter|half|past|\d+|[ap]\.?m\.?|noon|minutes) )\bto (?=(?:\d[\d:.]*(?:[ap]m)?|noon|half|quarter|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b)/gi;
/** The hour in what they say. "Lunch at 2" is in the afternoon, whichever of the two is nearer to when it was. */
export function hourIn(day: Day, thing: Pick<Thing, "start"> | null, text: string): Minute | null {
  // The rules can tell which hour is not there yet, and in an empty day that is every hour.
  const said = hourNotIn({ ...day, things: [] }, text.replace(MOVED_TO, "at "));
  if (!said) return null;
  const minute = minuteOf(said);
  if (SURE.test(text)) return minute;
  const was = thing?.start ?? day.minute;
  const [near] = [minute % HALF_A_DAY, (minute % HALF_A_DAY) + HALF_A_DAY]
    .filter((one) => one > day.minute)
    .sort((a, b) => Math.abs(a - was) - Math.abs(b - was));
  return near ?? minute;
}
function minuteOf(said: string): Minute {
  if (said === "noon") return HALF_A_DAY;
  if (said === "midnight") return 0;
  const [, hour, minutes = "0", half] = /^(\d+)(?::(\d+))? (am|pm)$/.exec(said)!;
  return (Number(hour) % 12) * 60 + Number(minutes) + (half === "pm" ? HALF_A_DAY : 0);
}

export const pullsFor = ({ thing, how, at, parts = [] }: Wish): Pull[] => [
  ...(thing.state === "on" || how === "wait" || how === "off"
    ? []
    : [{ name: "restore" as const, args: { thing: thing.key } }]),
  {
    name: (
      {
        at: "move",
        later: "move",
        earlier: "move",
        wait: "later",
        online: "goOnline",
        home: "atHome",
        off: "drop",
      } as const
    )[how],
    args: { thing: thing.key, ...(at === undefined ? {} : { start: at }) },
  },
  ...parts.flatMap((part) => (part.state === "on" ? pullsFor({ thing: part, how }) : [])),
];

const WHO_HAS =
  /^(?:and |but |so |then )*who(?:'s| is| has| will have| looks after| will look after| is looking after| is with| will be with| watches| minds| takes care of)(?: (?:got|with|looking after|watching|minding))? (?<who>.+?)(?: (?:then|now|at that time|at .+))?\W*$/;
/** Who has the child at that hour. null when that is not the question, or the day does not tell. */
export function whoHas(day: Day, text: string, then: Minute | null): string | null {
  const who = WHO_HAS.exec(flat(text).trim())?.groups!.who;
  const child = day.people.find(({ name, role }) => role === "child" && flat(name) === who);
  const at = hourIn(day, null, text) ?? (/\bnow\b/i.test(text) ? day.minute : then);
  if (!child || at === null) return null;
  const isThen = ({ from, until }: { from: Minute; until: Minute }) => from <= at && at < until;
  const name = inside(child.name);
  const [thing] = day.things
    .filter(({ state, start, end }) => state === "on" && isThen({ from: start, until: end }))
    .filter(({ doer, with: others }) => doer !== null && others.includes(child.key))
    .sort((a, b) => Number(b.light) - Number(a.light));
  const hour = clock(at);
  if (thing)
    return thing.doer === "you"
      ? `You have ${name} at ${hour}, until ${clock(thing.end)}.`
      : `${upper(inside(nameOf(day, thing.doer)))} has ${name} at ${hour}, until ${clock(thing.end)}.`;
  const block = day.blocks.find((one) => one.who === child.key && one.where !== null && isThen(one));
  return block && block.where !== "Home" ? `${upper(name)} is at ${inside(block.where!)} at ${hour}.` : null;
}

/** "Lunch with Dad at 3 pm" */
export const nameAt = (thing: Thing, start = thing.start) => `${upper(nameThing(thing))} at ${clock(start)}`;
