import { literal } from "./literal.ts";
import { KIND_WORDS } from "./kinds.ts";
import { HOME } from "./types.ts";
import type { Day, Minute, Person, Thing } from "./types.ts";

/** 900 becomes "3 pm", 690 becomes "11:30 am". */
export function clock(minute: Minute): string {
  const m = ((Math.round(minute) % 1440) + 1440) % 1440;
  if (m === 720) return "noon";
  if (m === 0) return "midnight";
  const hour = Math.floor(m / 60) % 12 || 12;
  return `${hour}${m % 60 ? `:${String(m % 60).padStart(2, "0")}` : ""} ${m < 720 ? "am" : "pm"}`;
}

export const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const noStop = (sentence: string) => sentence.trim().replace(/[.!]+$/, "");
/** "Dad", "Dad and Jo", "Dad, Jo and Maya". */
export const list = (words: readonly string[]) =>
  words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;

export const personOf = (day: Day, key: string | null): Person | undefined => day.people.find((p) => p.key === key);
export const nameOf = (day: Day, key: string | null): string => {
  const person = personOf(day, key);
  return !person ? "nobody" : person.role === "you" ? "you" : person.name;
};

const VERBS = new Set(("pick drop look watch call buy take walk meet finish get collect fetch bring send write visit return clean cook make " +
  "feed wait pack fix water ring see do go help prepare post pay mind babysit book order wash plan read study bake tidy hand " +
  "print sign give grab run renew file submit practise revise drive move set hang mow build change").split(" "));
const VERB_NEXT = /^(with|from|for|about|and|at|on|in|of|through)$/;

/** "Pick up Leo" is something you do. "Call with Mum" and "Dentist" are things you are at. */
export function isAction(title: string): boolean {
  const [first = "", second] = title.toLowerCase().split(/\s+/);
  return VERBS.has(first) && second !== undefined && (!VERB_NEXT.test(second) || first === "wait" || first === "look");
}

const COMMON = new Set([...KIND_WORDS, ...("big birthday family party band flat hotel photos statistics team weekly monthly quarterly work revision " +
  "maths history science first last second final new old quick long short early late spare the a an my our board project product " +
  "sales design surprise piano guitar violin eye job").split(" ")]);
const BARE_FIRST = /^(lunch|dinner|breakfast|brunch|supper|coffee|tea|drinks|school|church|work|revision|homework|groceries|errands|therapy|physio|yoga|pilates|ballet|football|soccer|tennis|cricket|basketball|karate|judo|choir|bedtime|swim|date|\w+ing|\S+['’]s?)$/;
const BARE_LAST = /(^|\s)(practice|training|school|yoga|coffee|homework|shopping|prep)$/;

/** Lower case at the start, unless the word looks like a name. */
const soften = (title: string) => {
  const first = title.split(/\s+/)[0]!;
  return COMMON.has(first.toLowerCase()) ? first.toLowerCase() + title.slice(first.length) : title;
};
const withArticle = (title: string) => {
  const soft = soften(title);
  const first = soft.split(/\s+/)[0]!.toLowerCase();
  const head = soft.split(/ (?:with|at|for|to|of) /)[0]!.toLowerCase();
  const own = /^(the|a|an|my|our|your|his|her|their|next|some)$/.test(first);
  return own || BARE_FIRST.test(first) || BARE_LAST.test(head) ? soft : `the ${soft}`;
};

const IRREGULAR: Record<string, string> = { do: "does", go: "goes" };
const thirdPerson = (verb: string) =>
  IRREGULAR[verb] ?? (/(s|x|z|ch|sh)$/.test(verb) ? `${verb}es` : /[^aeiou]y$/.test(verb) ? `${verb.slice(0, -1)}ies` : `${verb}s`);
const gerund = (verb: string) =>
  /[^e]e$/.test(verb) ? `${verb.slice(0, -1)}ing` : /^[^aeiou]*[aeiou][bdgmnprt]$/.test(verb) ? `${verb}${verb.slice(-1)}ing` : `${verb}ing`;
const onVerb = (title: string, change: (verb: string) => string) => {
  const [first = "", ...rest] = title.split(/\s+/);
  return [change(first.toLowerCase()), ...rest].join(" ");
};

/** The thing as a noun: "the dentist", "lunch with Dad", "picking up Leo". */
export const nameThing = (thing: Pick<Thing, "title">) => (isAction(thing.title) ? onVerb(thing.title, gerund) : withArticle(thing.title));

const SINGULAR = /(ss|us|is|ics|tennis|maths|swimming lessons)$/;
/** "Lunch waits", but "the party photos wait". Give the verb as it is for one thing. */
export function agree(thing: Pick<Thing, "title">, verb: string): string {
  const head = thing.title.split(/ (?:with|at|for|to|of|in) /)[0]!.toLowerCase();
  if (isAction(thing.title) || !/s$/.test(head) || /['’]s$/.test(head) || SINGULAR.test(head)) return verb;
  return verb === "is" ? "are" : verb === "goes" ? "go" : verb.replace(/s$/, "");
}

/** The thing as something you do: "pick up Leo", or null when you are only at it. */
export const doThing = (thing: Pick<Thing, "title">) => (isAction(thing.title) ? onVerb(thing.title, (verb) => verb) : null);

/** "Dad picks up Leo", "Maya does the big pitch", "Jo takes Leo to swimming". */
export function doesThing(day: Day, thing: Thing): string {
  const who = nameOf(day, thing.doer), you = who === "you";
  if (isAction(thing.title)) return `${who} ${onVerb(thing.title, you ? (verb) => verb : thirdPerson)}`;
  const child = childIn(day, thing);
  if (child) return `${who} ${you ? "take" : "takes"} ${child.name} to ${nameThing({ title: without(thing.title, child.name) })}`;
  return `${who} ${you ? "do" : "does"} ${nameThing(thing)}`;
}
export const childIn = (day: Day, thing: Thing) => thing.with.map((key) => personOf(day, key)).find((p) => p?.role === "child");

const spot = (where: string) => (where === HOME ? "at home" : `at ${/^[A-Z][a-z]+$/.test(where) && COMMON.has(where.toLowerCase()) ? `the ${where.toLowerCase()}` : where}`);

/** Where a person is during a thing: "at the dentist", "in the stand-up". Somebody who is only taken along is at its place. */
export function atThing(day: Day, thing: Thing, who: string): string {
  const person = personOf(day, who);
  if (thing.doer !== who && isAction(thing.title)) return spot(thing.where);
  const name = person && person.role !== "you" ? nameThing({ title: without(thing.title, person.name) }) : nameThing(thing);
  if (isAction(thing.title)) return name;
  const travels = thing.place === "airport" || thing.place === "station";
  return `${thing.place === "online" ? "in" : travels ? "on" : "at"} ${name}`;
}

/** "Lunch with Dad" is just "Lunch" when you say it to Dad. */
export const without = (title: string, name: string) =>
  title.replace(new RegExp(`\\s+(with|for)\\s+${literal(name)}$`, "i"), "");

/** "You woke up sick" becomes "I woke up sick", for a letter that you sign. */
export const toMe = (text: string) =>
  text
    .replace(/\b([Yy])ou are\b/g, "I am").replace(/\b[Yy]ou['’]re\b/g, "I'm")
    .replace(/\bYour\b/g, "My").replace(/\byour\b/g, "my").replace(/\b[Yy]ourself\b/g, "myself")
    .replace(/(^|[.!?,]\s+|\b(?:and|so|that|because|when|if|but)\s+)[Yy]ou\b/g, "$1I").replace(/\b[Yy]ou\b/g, "me");

/** "I woke up sick" becomes "You woke up sick", for a screen that talks to you. */
export const toYou = (text: string) =>
  text
    .replace(/\b[Ii] am\b/g, "you are").replace(/\b[Ii]['’]?m\b/g, "you're").replace(/\b[Ii] was\b/g, "you were")
    .replace(/\b[Ii](?=\b)(?!['’]?[a-z])/g, "you").replace(/\bi(?=['’])/gi, "you")
    .replace(/\bmyself\b/gi, "yourself").replace(/\bmy\b/gi, "your").replace(/\bmine\b/gi, "yours").replace(/\bme\b/gi, "you")
    .replace(/(^|[.!?]\s+)([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase());
