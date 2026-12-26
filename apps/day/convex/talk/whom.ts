// "Can you ask only Dad?" What they say about whom a plan asks, read without a model, and held against the plan afterwards:
// a planner that says "Done" and asks somebody else has lied. What is not plain about people is left alone here.
import { inside, letters, list, nameOf, nameThing, originOf, upper } from "day-rules";
import type { Day, Thing } from "day-rules";
import { flat, hourIn, thingsIn } from "./plain";

/** Everybody else stays out of it, these stay out of it, no more than so many, or fewer than now. */
export type Whom = {
  only: string[] | null;
  not: string[];
  /** "Ask Mum instead of Omar" wants Mum asked too. */
  also: string[];
  most: number | null;
  fewer: boolean;
};

const ASK =
  "(?:ask|asking|bother|bothering|trouble|troubling|involve|involving|contact|contacting|call|calling|text|texting|message|messaging|tell|telling|write to|writing to|need|needing|use|using)";
const NOBODY = "(?:nobody|no one|no-one)",
  ANYBODY = "(?:anybody|anyone|any one|people|others|everybody|everyone)",
  BUT = "(?:else )?(?:but|except|except for|other than|besides|apart from)",
  NOT = "(?:don't|do not|dont|never|not|without|rather not|stop|avoid)",
  MANY = "(?:people|persons?|ones?|messages?|texts?|favou?rs?|of them)";
const NUMBERS = ["no", "one", "two", "three", "four", "five", "six", "seven"];
const HOW_MANY = `(?<n>\\d|a single|${NUMBERS.join("|")})`;
const said = (text: string) => new RegExp(text, "u");

const ONLY_BEFORE = [
    said(`(?:\\b${NOT}\\b.*\\b${ANYBODY}|\\b${NOBODY}) ${BUT} (?<who>.+)`),
    said(`\\b(?:only|just) ${ASK} (?<who>.+)`),
    said(`\\b${ASK} (?:only|just|nobody but|no one but) (?<who>.+)`),
    said(`^(?:only|just) (?<who>.+)`),
  ],
  ONLY_AFTER = [
    said(
      `\\b${ASK} (?<who>.+?),? (?:only|alone|and (?:nobody|no one|no-one) else|and that's (?:it|all))\\W*$`,
    ),
    said(`^(?<who>.+?),? (?:only|and (?:nobody|no one|no-one) else)\\W*$`),
  ],
  NONE = [
    said(`\\b${ASK} ${NOBODY}\\b`),
    said(
      `\\b${NOT} (?:(?:want|have|need) to )?${ASK} (?:anybody|anyone|a soul|people|others|any of them)\\b`,
    ),
  ],
  FEWER = [
    said(`\\b(?:fewer|less|not so many|not as many|not that many|too many|so many|fewest) ${MANY}\\b`),
    said(`\\b${ASK} (?:fewer|less)\\b`),
    said(`\\b${MANY} (?:is|are) too (?:many|much)\\b`),
    // "This still asks four people" is what they want to be rid of.
    said(
      `\\bstill (?:asks?|asking|needs?|bothers?|involves?) (?:\\d|${NUMBERS.join("|")}|too many|so many) ${MANY}\\b`,
    ),
  ],
  JUST_SO_MANY = [said(`\\b${ASK} (?:only|just) ${HOW_MANY}\\W*$`)],
  INSTEAD = [said(`\\b${ASK} (?<also>.+?) (?:instead of|and not|rather than|not) (?<who>.+)`)],
  MOST = [
    said(
      `\\b(?:only|just|at most|no more than|max|maximum|not more than) (?:${ASK} )?${HOW_MANY} ${MANY}\\b`,
    ),
    said(`\\b${ASK} (?:only |just |at most |no more than )?${HOW_MANY} ${MANY}\\b`),
    said(`\\b${HOW_MANY} ${MANY} (?:at most|max|tops|only)\\b`),
  ],
  LEFT_OUT = [
    said(`\\b${ANYBODY} ${BUT} (?<who>.+)`),
    said(`\\b(?:leave|keep) (?<who>.+?) (?:out|alone|in peace)\\b`),
    said(`\\b${NOT} (?:(?:want|have|need) to )?${ASK} (?<who>.+)`),
    said(`\\b(?:without|not) (?<who>.+)`),
  ];

/** "The dentist" is somebody to ask, and "my dentist appointment at 3" is not. */
export const thingsNotPeople = (day: Day, text: string): Thing[] => {
  const desks = day.people.filter(({ role }) => role === "desk").map(({ name }) => flat(name));
  return thingsIn(day, text).filter(({ title }) => !desks.some((name) => name.endsWith(flat(title))));
};
/** Whoever can be asked and is named in these words. */
export function namesIn(day: Day, text: string): string[] {
  const words = new Set((flat(text).match(/[\p{L}\d'-]+/gu) ?? []).map((word) => word.replace(/'s$/, "")));
  return day.people
    .filter(({ role }) => role === "adult" || role === "desk")
    .filter(({ name }) =>
      flat(name)
        .replace(/^(?:the|your|my) /, "")
        .split(" ")
        .every((word) => words.has(word)),
    )
    .map(({ key }) => key);
}

/** What they say about whom to ask. null when they say nothing about that. */
export function whomIn(day: Day, text: string): Whom | null {
  const whom: Whom = { only: null, not: [], also: [], most: null, fewer: false };
  let isSaid = false;
  for (const part of flat(text).split(/[.!?;\n]+\s*|,? but (?=(?:not|don't|without|leave)\b)/)) {
    const find = (all: RegExp[]) => all.map((one) => one.exec(part)?.groups).find((one) => one !== undefined);
    const is = (all: RegExp[]) => all.some((one) => one.test(part));
    const named = (all: RegExp[]) =>
      all.map((one) => namesIn(day, one.exec(part)?.groups?.who ?? "")).find((who) => who.length) ?? [];
    // "Lunch with Dad only at 2" is about lunch, and "only the dentist" is about whom to ask.
    const isAbout = thingsNotPeople(day, part).length > 0;
    const only = isAbout && !said(`\\b${ASK}\\b`).test(part) ? [] : named([...ONLY_BEFORE, ...ONLY_AFTER]);
    const just = find(JUST_SO_MANY)?.n,
      n = just ?? find(MOST)?.n;
    const also = namesIn(day, find(INSTEAD)?.also ?? "");
    if (also.length && named(INSTEAD).length) {
      whom.also.push(...also);
      whom.not.push(...named(INSTEAD));
    } else if (only.length) whom.only = [...(whom.only ?? []), ...only];
    else if (is(NONE)) whom.only = [];
    else if (!just && is(FEWER)) whom.fewer = true;
    else if (n) whom.most = n === "a single" ? 1 : NUMBERS.includes(n) ? NUMBERS.indexOf(n) : Number(n);
    else {
      const not = isAbout && !said(`\\b${ASK}\\b`).test(part) ? [] : named(LEFT_OUT);
      if (!not.length) continue;
      whom.not.push(...not);
    }
    isSaid = true;
  }
  return isSaid ? whom : null;
}

/** Who has to say yes when they keep this day. */
export const asked = (real: Day, day: Day): string[] =>
  letters(real, day)
    .filter(({ asks }) => asks)
    .map(({ to }) => to);

/** How many people too many a day asks. Nobody: it is as they said. */
export function tooMany(real: Day, now: Day, whom: Whom, day: Day): number {
  const all = asked(real, day),
    { only, not, also, most, fewer } = whom;
  return Math.max(
    all.filter((who) => (only && !only.includes(who)) || not.includes(who)).length +
      also.filter((who) => !all.includes(who)).length,
    most === null ? 0 : all.length - most,
    // Whoever says a name too has said which ones are too many.
    fewer && !only && !not.length && most === null ? all.length - asked(real, now).length + 1 : 0,
  );
}

const names = (day: Day, who: string[]) => list(who.map((one) => inside(nameOf(day, one))));
/** Everybody who can be asked and who they want left out of it. */
export const leftOut = (day: Day, { only, not }: Whom): string[] =>
  day.people
    .filter(
      ({ key, role }) =>
        (role === "adult" || role === "desk") && (not.includes(key) || (only && !only.includes(key))),
    )
    .map(({ key }) => key);

/** "Ask only Dad and the dentist", for a button. */
export const asksOnly = (day: Day, who: string[]) =>
  who.length ? `Ask only ${names(day, who)}` : "Ask nobody";

/** What comes of it: who has to say yes now, all of them. */
export function whoIsAsked(real: Day, day: Day): string {
  const all = asked(real, day);
  if (!all.length) return "Nobody has to say yes now.";
  return all.length > 1
    ? `${upper(names(day, all))} have to say yes now, and nobody else.`
    : `Only ${names(day, all)} has to say yes now.`;
}

/** Why it was not done. */
export function noSuchDay(real: Day, now: Day, whom: Whom): string {
  const { only, not, also, most } = whom;
  const what = only
    ? only.length
      ? `asks only ${names(now, only)}`
      : "asks nobody"
    : not.length
      ? `${also.length ? `asks ${names(now, also)} and ` : ""}does not ask ${names(now, not)}`
      : `asks fewer than ${NUMBERS[most === null ? asked(real, now).length : most + 1] ?? "so many"} people`;
  return `I found no day that works and ${what.replace(/\bone people\b/, "one person")}.`;
}

const CALLED_OFF = /\b(?:cancel|skip|drop|scrap|call off|get rid of|remove)\b/;
const HOLDS: [RegExp, (now: Thing, was: Thing) => boolean][] = [
  [CALLED_OFF, ({ state }) => state !== "on"],
  [/\b(?:another day|some other day|tomorrow|next week|postpone|not today)\b/, ({ state }) => state !== "on"],
  [/\bat home\b/, ({ state, where }) => state === "on" && where === "Home"],
  [
    /\b(?:online|video call|by phone|on the phone)\b/,
    ({ state, place }) => state === "on" && place === "online",
  ],
  [/\b(?:shorter|shorten|cut short)\b/, (now, was) => now.end - now.start < was.end - was.start],
  [/\blater\b/, (now, was) => now.state !== "on" || now.start > was.start],
  [/\b(?:earlier|sooner)\b/, (now, was) => now.state === "on" && now.start < was.start],
];
const DOES_NOT = [
  /\b(?:don't|do not|never) (?:let|have|ask|get|make) (?<who>[^,.?!]+?) (?:to )?(?=(?<what>.+))/,
  /^(?:but |and |sorry,? |no,? )*(?<who>[^,.?!]+?) (?:can't|cannot|can not|won't|shouldn't|should not|doesn't want to|(?:isn't|is not) (?:able|going) to)\b(?=(?<what>.+))/,
];
const DOES =
  /\b(?:can|could|let|have|ask|get|maybe|should) (?<who>[^,.?!]+?) (?:to |please )?(?:do|take|handle|run|give|look after|watch|mind|pick up|collect|fetch|walk|go|drive|cover|stay|help|be with|have)\b|\bgive (?:.+) to (?<to>[^,.?!]+)/;

/** "Can Jo do it?" Somebody who can be asked, and is to do something. */
export function doerIn(day: Day, text: string): string | null {
  const low = flat(text);
  if (/\b(?:not|never|without|\w+n't)\b/.test(low)) return null;
  const said = DOES.exec(low)?.groups;
  const [who, more] = namesIn(day, said?.who ?? said?.to ?? "");
  return who && !more ? who : null;
}
/** "Can Jo pick up Leo?" and nothing about how or when: one thing for one person. */
export function handIn(day: Day, text: string): { thing: Thing; parts: Thing[]; who: string } | null {
  const who = MYSELF.test(flat(text)) ? "you" : doerIn(day, text),
    [thing, ...parts] = thingsIn(day, text);
  if (
    !who ||
    !thing ||
    parts.some(({ key }) => originOf(key) !== originOf(thing.key)) ||
    HOLDS.some(([says]) => says.test(flat(text)))
  )
    return null;
  const at = hourIn(day, thing, text);
  return at === null || (at === thing.start && !parts.length)
    ? { thing, parts: [thing, ...parts], who }
    : null;
}
/** "I'll do the photos myself" */
const MYSELF = /^(?:i|let me|can i|could i)\b.*\bmyself\b/;

const WHO_AGREES =
  /\b(?:who|whom|how many)\b.*\b(?:asks?|asked|asking|agrees?|says? yes|messages?|texts?|tell|bother)\b/;
/** "Who do I still have to ask?" The letters know, and a model guesses. null when it asks something else. */
export const whoAgrees = (real: Day, day: Day, text: string): string | null =>
  WHO_AGREES.test(flat(text)) && !thingsIn(day, text).length && !namesIn(day, text).length
    ? whoIsAsked(real, day)
    : null;
/** "Jo can't look after Leo." Who is not to do what. */
export function neverIn(day: Day, text: string): { thing: string; who: string } | null {
  const said = DOES_NOT.map((one) => one.exec(flat(text))?.groups).find((one) => one !== undefined);
  const [who, another] = namesIn(day, said?.who ?? "");
  const [thing, more] = new Set(thingsIn(day, said?.what ?? "").map(({ key }) => key.split("~")[0]!));
  return who && !another && thing && !more ? { thing, who } : null;
}
const does = (day: Day, { thing, who }: { thing: string; who: string }) =>
  day.things.some(({ key, state, doer }) => key.split("~")[0] === thing && state === "on" && doer === who);
/** They want somebody not to do a thing, and nobody asked them to. */
export function isNeverSo(day: Day, text: string): boolean {
  const never = neverIn(day, text);
  return !!never && !does(day, never);
}

/** What they asked for in so many words and this day does not do, in a sentence. null: it does, or nobody but they can tell. */
export function notDone(now: Day, day: Day, text: string): string | null {
  const low = flat(text),
    named = thingsIn(now, text);
  const rowsOf = (day: Day, { key }: Thing) =>
    day.things.filter((one) => one.key === key || one.key.startsWith(`${key}~`));
  const isChanged = named.some(
    (thing) => JSON.stringify(rowsOf(now, thing)) !== JSON.stringify(rowsOf(day, thing)),
  );
  if (named.length && !isChanged && !neverIn(now, text))
    return `That would leave ${list(named.map(nameThing))} as before.`;
  const [thing, another] = named;
  const how = HOLDS.filter(([says]) => says.test(low));
  if (thing && !another && how.length === 1 && !/\b(?:not|don't|do not|instead)\b/.test(low)) {
    const holds = rowsOf(day, thing).some((one) => how[0]![1](one, thing));
    if (!holds) return `That would do something else with ${nameThing(thing)}.`;
  }
  const never = neverIn(now, text);
  if (never && does(day, never)) return `${upper(inside(nameOf(now, never.who)))} would still have to do it.`;
  const who = doerIn(now, text);
  if (!who) return null;
  const doing = (one: Day) =>
    one.things.filter(({ state, doer, ride }) => state === "on" && (doer === who || ride === who));
  const before = new Set(doing(now).map((one) => JSON.stringify(one)));
  return doing(day).some((one) => !before.has(JSON.stringify(one)))
    ? null
    : `${upper(inside(nameOf(now, who)))} would not do any more than before.`;
}
