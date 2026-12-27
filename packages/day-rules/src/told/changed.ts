// "Mum can get him, but she has to leave by four." The day is planned already, and now somebody answered. Whoever reads it says
// who does what from now on, what is possible again, and which of the things a machine made of the words were never meant.
import { handed } from "../favours.ts";
import { literal } from "../literal.ts";
import { problems } from "../problems.ts";
import { HOME } from "../types.ts";
import type { Block, Day, Firm, Minute, Person, Shock, Thing, Wanted } from "../types.ts";
import { clock, nameOf } from "../words.ts";
import { sharesAWord } from "./amiss.ts";
import { missedIn } from "./settle.ts";
import { minuteIn, written } from "./told.ts";
import { Words } from "./words.ts";

export type SensedChange = {
  /** Which of the machine's guesses are what they meant, counted from 1. */
  right: number[];
  /** Somebody said that they do it, or that they drive there. `n` is the number on the list. */
  helps: { who: string; n: number; how: "does" | "drives" }[];
  /** Between which hours somebody has time for that. */
  hours: { who: string; from?: string | null; until?: string | null }[];
  /** What can happen as planned again. */
  works: number[];
  /** What has other hours now, or takes only so long. */
  times: { n: number; start?: string | null; end?: string | null; minutes?: number | null }[];
  /** When it can be done at all. */
  opens: { n: number; from?: string | null; until?: string | null }[];
  /** What they need not do any more. */
  drops: number[];
};
/** What the words change about a thing that is on the day. */
export type Eased = {
  thing: string;
  /** Names, because whoever says yes may be new here. */
  does?: string;
  drives?: string;
  /** Nothing is in its way any more. */
  works?: true;
  off?: NonNullable<Thing["off"]>;
  /** The latest it can be over. */
  by?: Minute;
  /** They agreed that it takes less time. */
  ends?: Minute;
};
type Read = {
  people: Person[];
  things: Thing[];
  busy: { who: string; blocks: Block[] }[];
  travel: number | null;
  shock: Shock | null;
  wishes?: Wanted[];
  unsure: string[];
  questions?: { says: string }[];
};

const DAY_ENDS = 30 * 60,
  HALF_DAY = 12 * 60,
  SHORTEST = 5;
const NOT_CLEAR = "I could not make out what this changes. Say who can't do what, or what has a new time.";
const same = (a: string, b: string) => plain(a) === plain(b);
const plain = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/^(?:my|your|our|the) /, "");

/** Everything that still happens, in its order. The numbers a model uses stand for these. */
const listed = (day: Day): Thing[] =>
  day.things
    .filter(({ state, end }) => state === "on" && end > day.minute)
    .toSorted((a, b) => a.start - b.start);

/** One guess of the machine in a sentence, and the reading without it. */
type Guess<Of> = { says: string; without: (read: Of) => Of };
function guessesIn<Of extends Read>(day: Day, read: Of): Guess<Of>[] {
  const all = [...day.things, ...read.things, ...(read.shock?.add ?? [])],
    title = (key: string) => JSON.stringify(all.find((one) => one.key === key)?.title ?? key),
    who = (key: string) =>
      key === "you" ? "you" : ([...day.people, ...read.people].find((one) => one.key === key)?.name ?? key);
  const less =
    <Key extends keyof Shock>(key: Key, is: (one: never) => boolean) =>
    (from: Of): Of =>
      from.shock && Array.isArray(from.shock[key])
        ? {
            ...from,
            shock: { ...from.shock, [key]: (from.shock[key] as never[]).filter((one) => !is(one)) },
          }
        : from;
  const { shock } = read,
    at = ({ start, end }: { start: Minute; end: Minute }) => `${written(start)} to ${written(end)}`,
    time = ({ from, until, why }: Block) => `from ${written(from)} to ${written(until)} (${why})`;
  return [
    ...read.things.map((one) => ({
      says: `New on the day: ${JSON.stringify(one.title)}, ${at(one)}, done by ${who(one.doer ?? "nobody")}`,
      without: (from: Of) => ({ ...from, things: from.things.filter(({ key }) => key !== one.key) }),
    })),
    ...read.busy.map((one) => ({
      says: `${who(one.who)} has no time ${one.blocks.map(time).join(", and ")}`,
      without: (from: Of) => ({ ...from, busy: from.busy.filter((other) => other.who !== one.who) }),
    })),
    ...(shock?.add ?? []).map((one) => ({
      says: `New on the day: ${JSON.stringify(one.title)}, ${at(one)}, done by ${who(one.doer ?? "nobody")}`,
      without: less("add", ({ key }: Thing) => key === one.key),
    })),
    ...(shock?.move ?? []).map((one) => ({
      says: `${title(one.thing)} is now ${at(one)}`,
      without: less("move", ({ thing }: { thing: string }) => thing === one.thing),
    })),
    ...(shock?.stuck ?? []).map((one) => ({
      says: `${title(one.thing)} can't happen as planned: ${one.why}`,
      without: less("stuck", ({ thing }: { thing: string }) => thing === one.thing),
    })),
    ...(shock?.gone ?? []).map((one) => ({
      says: `${title(one)} is off, and nobody has to do anything about it`,
      without: less("gone", (key: string) => key === one),
    })),
    ...(shock?.blocks ?? []).map((one) => ({
      says: `${who(one.who)} has no time ${time(one)}`,
      without: less("blocks", ({ key }: Block) => key === one.key),
    })),
    ...((read.travel ?? shock?.travel)
      ? [
          {
            says: `Every way takes ${read.travel ?? shock?.travel} minutes now`,
            without: (from: Of) => ({
              ...from,
              travel: null,
              shock: from.shock && { ...from.shock, travel: null, rides: [] },
            }),
          },
        ]
      : []),
    ...(read.wishes ?? []).map((one) => ({
      says: `They ask of every plan: ${asked(one, title, who)}`,
      without: (from: Of) => ({ ...from, wishes: from.wishes?.filter((other) => other !== one) }),
    })),
    ...read.unsure.map((says) => ({
      says: `It would tell them: ${JSON.stringify(says)}`,
      without: (from: Of) => ({ ...from, unsure: from.unsure.filter((one) => one !== says) }),
    })),
    ...(read.questions ?? []).map(({ says }) => ({
      says: `It would ask them: ${JSON.stringify(says)}`,
      without: (from: Of) => ({
        ...from,
        questions: from.questions?.filter((one) => one.says !== says),
      }),
    })),
  ];
}
function asked(one: Wanted, title: (key: string) => string, who: (key: string) => string): string {
  switch (one.kind) {
    case "spare":
      return `nothing more for ${who(one.who)}`;
    case "keep":
      return `${title(one.thing)} stays as it is`;
    case "wait":
      return `${title(one.thing)} may wait`;
    case "home":
      return `at home from ${written(one.from)}`;
    case "free":
      return `free from ${written(one.from)} to ${written(one.until)}`;
    case "drive":
      return "no driving";
  }
}

/** What somebody has to read before they can tell what the words change. */
export function tellChange(day: Day, read: Read, text: string): string {
  const all = listed(day);
  const rows = all.map((one, i) =>
    [
      `${i + 1}. ${JSON.stringify(one.title)}`,
      one.due ? `any time until ${written(one.due.by)}` : `${written(one.start)} to ${written(one.end)}`,
      `done by ${one.doer === null ? "nobody" : nameOf(day, one.doer)}`,
      ...(one.with.length ? [`with ${one.with.map((who) => nameOf(day, who)).join(" and ")}`] : []),
      ...(one.stuck === null ? [] : [`it can't happen like this: ${one.stuck}`]),
      ...(one.off ? [`not possible from ${written(one.off.from)} to ${written(one.off.until)}`] : []),
    ].join(", "),
  );
  const wrong = [...new Set([...(day.troubles ?? []).map(({ says }) => says), day.wrong ?? ""])].filter(
      Boolean,
    ),
    guesses = guessesIn(day, read);
  return [
    `Their day:\n${rows.join("\n")}`,
    `People: ${
      day.people
        .filter(({ role }) => role !== "you")
        .map(({ name, role }) => `${name} (${role})`)
        .join(", ") || "nobody else"
    }`,
    ...(wrong.length ? [`What went wrong before:\n${wrong.map((says) => `- ${says}`).join("\n")}`] : []),
    `Now they write:\n${JSON.stringify(text)}`,
    guesses.length
      ? `The machine's guesses:\n${guesses.map(({ says }, i) => `${i + 1}. ${says}`).join("\n")}`
      : "The machine made nothing of it.",
  ].join("\n\n");
}

/**
 * "Mum can get him, but she has to leave by four" is about him, and not about the parents evening at half past three. And a yes
 * from somebody with hours is a yes to the one thing that needs somebody.
 */
function whatTheyDo(
  day: Day,
  all: readonly Thing[],
  helps: SensedChange["helps"],
  hours: readonly string[],
  text: string,
): SensedChange["helps"] {
  const broken = new Set(problems(day).flatMap(({ things }) => things)),
    needs = (one: Thing) => broken.has(one.key) || one.stuck !== null || one.doer === null,
    isMeant = ({ n }: { n: number }) => needs(all[n - 1]!) || sharesAWord(all[n - 1]!.title, text),
    isCare = ({ n }: { n: number }) => LOOKS_AFTER.test(all[n - 1]!.title);
  // Your niece lends you her laptop, and you do the work on it.
  if (LENDS.test(text) && !DOES_IT.test(text)) return [];
  const meant = helps.some(isMeant) ? helps.filter((one) => isMeant(one) || isCare(one)) : helps;
  const [first] = hours,
    lost = all.findIndex(
      ({ ride, stuck, lifts }) =>
        ride === "lost" &&
        stuck !== null &&
        lifts?.some((key) => day.people.some((one) => one.key === key && same(one.name, first ?? ""))),
    );
  // Whoever could drive you says from when: that is a yes.
  if (lost >= 0)
    return [
      { who: first!, n: lost + 1, how: "drives" },
      ...meant.filter(({ who, n }) => n !== lost + 1 && !same(who, first!)),
    ];
  // "Mum can get him": she fetches him, also when whoever read it only thought of the hours after that.
  const [fetch, ...more] = all.flatMap((one, i) => (needs(one) && FETCHES.test(one.title) ? [i + 1] : []));
  if (fetch && !more.length && GETS.test(text) && meant.length && !meant.some(({ n }) => n === fetch))
    return [{ who: meant[0]!.who, n: fetch, how: "does" }, ...meant];
  if (helps.some(isMeant) || !YES.test(text)) return meant;
  const open = all.flatMap((one, i) =>
      needs(one) && one.doer === "you" && !one.firm.includes("who") ? [i + 1] : [],
    ),
    // "Harjit can do it" is about the cake that nobody can fetch, and not about the party.
    [who, ...others] = [...new Set([...hours, ...helps.map((one) => one.who)])];
  return who && !others.length && open.length === 1 ? [{ who, n: open[0]!, how: "does" }] : meant;
}
const FETCHES = /^(?:pick up|collect|fetch|get)\b/i,
  GETS = /\bcan (?:get|fetch|collect|pick up|pick) (?:him|her|them|it)\b/i;
const LENDS = /\b(?:lends?|lending|borrow|loan(?:s|ing)?)\b/i,
  DOES_IT = /\b(?:does it|do it|do that|for me|instead of me|take over|takes over)\b/i;

type Hours = { key: string; who: string; from: Minute | undefined; until: Minute | undefined };
/** "Only from half past ten" is not that she is away from then on. */
const isAgainst = (block: Block, { key, from = 0, until = DAY_ENDS }: Hours) =>
  block.who === key && block.from < until && block.until > from;
/** "Joana can only come at 10:30", "she has to leave by four", "from 11 until 1": hours next to a name need no guessing. */
function hoursOf(day: Day, text: string): Hours[] {
  const clocks = new Words(text).clocks();
  return day.people.flatMap(({ key, role, name }) => {
    const said = role === "you" ? null : new RegExp(`(?<!\\p{L})${literal(name)}(?!\\p{L})`, "iu").exec(text);
    if (!said) return [];
    let from: Minute | undefined, until: Minute | undefined;
    // "Ana can only make it at eight" is in the evening when dinner with her is.
    const theirs = listed(day).filter((one) => one.with.includes(key) || isIn(one.title, name)),
      isLate = theirs.length > 0 && theirs.every(({ start }) => start >= HALF_DAY);
    for (const [i, one] of clocks.entries()) {
      const itself = text.slice(one.from, one.to),
        before = text.slice(said.index + name.length, one.from) + (LEADS.exec(itself)?.[0] ?? "");
      // "But the hall opens at five" says nothing about them.
      if (one.from < said.index || /[.;!?]/.test(before) || SOMETHING_ELSE.test(before)) continue;
      if (day.people.some((other) => other.name !== name && other.role !== "you" && isIn(before, other.name)))
        continue;
      const isEarly = one.at < 6 * 60 || (isLate && one.at < HALF_DAY && !/\da\.?m\b| a\.?m\b/i.test(itself)),
        at = isEarly ? one.at + HALF_DAY : one.at;
      // "From eleven until one" is read as one.
      if (!HAS_TIME.test(before)) continue;
      if (from !== undefined && clocks[i - 1]?.from === one.from) until ??= at;
      else if (FROM.test(before)) from ??= at;
      else if (UNTIL.test(before)) until ??= at;
    }
    return from !== undefined || until !== undefined ? [{ key, who: name, from, until }] : [];
  });
}
const NOT = "(?:can['’]?t|cannot|won['’]?t|isn['’]?t|not)";
// "Yoga from ten to eleven" and "away until two" are when somebody has no time.
const HAS_TIME = new RegExp(
  `^(?!.*\\b(?:(?<!get )away|busy|works|working)\\b).*\\b(?:only|free|available|around|there|can|could|able|leave|go|gone|off|home|back|${NOT})\\b`,
  "is",
);
const LEADS = /^(?:(?:before|until|till?|by|at|from|after|around|about|for|to|between)\s+)+/i;
const FROM = new RegExp(
    `\\b(?:only (?:come|start|be there|make it|get there|get away|leave|help|do it)?|${NOT} (?:[^,]* )?(?:before|until|till?)|from|(?:free|there|available) (?:from|after)|(?<!(?:be|get|go) )(?:home|back) (?:by|at|from|after))\\s*(?:at |from |after |around )?$`,
    "i",
  ),
  UNTIL = new RegExp(
    `\\b(?:only until|until|till?|${NOT} (?:[^,]* )?after|(?:leave|go|gone|off) (?:by|at|before|for)|(?:be|get|go) (?:home|back) (?:by|at|before|for))\\s*(?:about |around )?$`,
    "i",
  ),
  SOMETHING_ELSE = /(?:,|\b(?:but|and|because|so|when|if))\s+(?:the|my|our|your|it|i|we)\b/i;
const YES =
  /\b(?:say?(?:s|id) (?:yes|ok(?:ay)?|sure)|can (?:do|come|get|help|take|cover|sit|mind|fetch)|will do)\b/i;
const DANCING = /\b(?:just|only)\b[^.]*\b(?:dancing|the dance|the disco)\b/i,
  PARTY = /\b(?:reception|party|wedding|ball|gala)\b/i;
/** It may go on for longer than we thought. */
const isPartOf = (one: Thing, part: Minute) =>
  part > one.start && part < Math.max(one.end, PARTY.test(one.title) ? one.start + 4 * 60 : 0);
const LOOKS_AFTER = /^(?:look after|care for|take care of|mind|watch|stay with|sit with|be with)\b/i;

/** "Tess just wants me there for the dancing" lets you off what is Tess's. Nan's funeral is none of her business. */
function mayLetOff(day: Day, one: Thing, text: string): boolean {
  const said = day.people.filter(({ role, name }) => role !== "you" && isIn(text, name)),
    others = day.people.filter(({ role, name }) => role !== "you" && isIn(one.title, name));
  if (sharesAWord(one.title, text)) return true;
  if (said.length) return said.some(({ key, name }) => isIn(one.title, name) || one.with.includes(key));
  // "She only needs me for the dancing": whoever it is, nobody lets you off a funeral, or what is about two different people.
  return others.length < 2 && !FAREWELL.test(one.title);
}
const isIn = (text: string, name: string) =>
  new RegExp(`(?<!\\p{L})${literal(name)}(?!\\p{L})`, "iu").test(text);
const FAREWELL = /\b(?:funeral|burial|cremation|wake|memorial)\b/i;

/** What was read, with the hours that somebody has. Nobody with common sense has to be there for that. Null without any. */
export function withHours<Of extends Read>(day: Day, read: Of, text: string) {
  const told = hoursOf(day, text),
    blocks = [...(read.shock?.blocks ?? []), ...read.busy.flatMap((one) => one.blocks)];
  // The machine knows them already?
  const isKnown = (one: Hours) =>
    blocks.some(({ who, until, from }) => who === one.key && (until === one.from || from === one.until)) &&
    !blocks.some((block) => isAgainst(block, one));
  // When nobody made anything of it, the rules read all of it once more.
  if (told.every(isKnown) || (!read.shock && !read.busy.length && !read.things.length)) return null;
  const right = guessesIn(day, read).map((_, i) => i + 1);
  return changedBy(
    day,
    read,
    { right, helps: [], hours: [], works: [], times: [], opens: [], drops: [] },
    text,
  );
}

/**
 * The reading with only what was meant, and with what nobody but a person would hear in the words. Hours count when they were
 * written, and names when somebody has them. Null when it knows no better than the machine did.
 */
export function changedBy<Of extends Read>(
  day: Day,
  read: Of,
  sensed: SensedChange,
  text: string,
): (Of & { eased: Eased[] }) | null {
  const all = listed(day),
    words = new Words(text),
    hours = words.hours();
  const at = (time: string | null | undefined): Minute | null => {
    const minute = minuteIn(time);
    return minute !== null && hours.has(minute % HALF_DAY) ? minute : null;
  };
  const isThere = (n: number) => all[n - 1] !== undefined;
  const isSomebody = (name: string) =>
    name.trim() !== "" &&
    !same(name, "you") &&
    ([...day.people, ...read.people].some((one) => one.role !== "you" && same(one.name, name)) ||
      words.has(name.trim().replace(/^(?:my|your|our) /i, "")));

  const { right, helps: does, ...more } = sensed;
  // They said that something happened. Whoever finds nothing right in it, and has nothing to put there instead, was no help.
  const isNoHelp = ![right, does, ...Object.values(more)].some((some) => Array.isArray(some) && some.length);
  const guesses = guessesIn(day, read),
    kept = (isNoHelp ? [] : guesses).reduce(
      (from, { without }, i) => (sensed.right.includes(i + 1) ? from : without(from)),
      read,
    );
  const told = hoursOf(day, text),
    theirHours: SensedChange["hours"] = [
      ...sensed.hours.filter(({ who }) => !told.some((one) => same(one.who, who))),
      ...told.map(({ who, from, until }) => ({
        who,
        ...(from === undefined ? {} : { from: written(from) }),
        ...(until === undefined ? {} : { until: written(until) }),
      })),
    ];
  const helps = whatTheyDo(
      day,
      all,
      sensed.helps.filter(({ who, n }) => isThere(n) && isSomebody(who)),
      theirHours.map(({ who }) => who).filter(isSomebody),
      text,
    ),
    // "He can come at half past four instead": the laptop has to be ready then, and nobody begins to repair it.
    later = sensed.times.flatMap(({ n, start, end }) => {
      const one = all[n - 1],
        by = at(start);
      return one?.due && !one.due.begins && by !== null && !end && by > one.due.by ? [{ one, by }] : [];
    }),
    // Whoever answered knew no hour for the dancing. It never begins with the soup.
    dance = all.findIndex((one) => DANCING.test(text) && PARTY.test(one.title) && one.start >= 16 * 60) + 1,
    hasPart = sensed.times.some(({ n, start }) => n === dance && minuteIn(start) !== null),
    given = dance && !hasPart ? [...sensed.times, { n: dance, start: written(20 * 60) }] : sensed.times,
    times = given.flatMap(({ n, start, end, minutes }: SensedChange["times"][number]) => {
      const one = later.some((other) => other.one === all[n - 1]) ? undefined : all[n - 1],
        // "Only for the dancing" is the end of the party, whoever knows when that begins.
        part = minuteIn(start),
        from = at(start) ?? (one && part !== null && isPartOf(one, part) ? part : null),
        until = at(end);
      if (!one || (from === null && until === null)) return [];
      const lasts = minutes && minutes >= SHORTEST ? minutes : one.end - one.start,
        begins = from ?? (until === null ? one.start : until - lasts),
        ends =
          until ??
          (at(start) === null && from !== null ? Math.max(one.end, begins + 2 * 60) : begins + lasts);
      return begins >= 0 && begins < ends && (begins !== one.start || ends !== one.end)
        ? [{ thing: one.key, start: begins, end: ends }]
        : [];
    }),
    drops = sensed.drops
      .flatMap((n) => all[n - 1] ?? [])
      .filter((one) => mayLetOff(day, one, text))
      .map(({ key }) => key),
    opens = sensed.opens.flatMap(({ n, from, until }) => {
      const one = all[n - 1],
        [first, last] = [at(from), at(until)];
      return one && (first !== null || last !== null) ? [{ one, first, last }] : [];
    }),
    shorter = sensed.times.flatMap(({ n, start, end, minutes }) => {
      const one = all[n - 1],
        isLess = one && minutes && minutes >= SHORTEST && minutes < one.end - one.start;
      return isLess && at(start) === null && at(end) === null ? [{ one, ends: one.start + minutes }] : [];
    }),
    works = [
      ...sensed.works,
      ...(LENDS.test(text) && !DOES_IT.test(text)
        ? sensed.helps.filter(({ n }) => all[n - 1]?.stuck).map(({ n }) => n)
        : []),
    ]
      .filter(isThere)
      .map((n) => all[n - 1]!.key);
  const people = [...kept.people];
  for (const { who } of helps)
    if (![...day.people, ...people].some((one) => one.role !== "you" && same(one.name, who)))
      people.push({
        ...{ key: `new-${plain(who).replace(/\W+/g, "-")}`, name: nameFor(who) },
        ...{ role: "adult", side: "home", ink: 1 },
      });
  const keyOf = (name: string) =>
    [...day.people, ...people].find((one) => one.role !== "you" && same(one.name, name))?.key;
  const busy = theirHours.flatMap(({ who, from, until }) => {
    const key = keyOf(who),
      [first, last] = [at(from), at(until)];
    if (!key || (first === null && last === null)) return [];
    const blockOf = (one: { from: Minute; until: Minute }, why: string): Block => ({
      ...{ key: `hours-${key}-${one.from}`, who: key, where: null, why },
      ...one,
    });
    const name = nameFor(who);
    return [
      {
        who: key,
        blocks: [
          ...(first === null
            ? []
            : [blockOf({ from: 0, until: first }, `${name} has no time before ${clock(first)}`)]),
          ...(last === null
            ? []
            : [blockOf({ from: last, until: DAY_ENDS }, `${name} has no time after ${clock(last)}`)]),
        ],
      },
    ];
  });

  const eased = new Map<string, Eased>(),
    ease = (thing: string, more: Omit<Eased, "thing">) =>
      eased.set(thing, { ...(eased.get(thing) ?? { thing }), ...more });
  for (const { who, n, how } of helps) ease(all[n - 1]!.key, { [how]: keyOf(who)! });
  for (const key of works) ease(key, { works: true });
  for (const { one, ends } of shorter) ease(one.key, { ends });
  for (const { one, by } of later) ease(one.key, { by });
  for (const { one, first, last } of opens) {
    if (first !== null)
      ease(one.key, { off: { from: 0, until: first, why: `${one.title} is possible from ${clock(first)}` } });
    if (last !== null) ease(one.key, { by: last });
  }
  const isTold = times.length || drops.length || busy.length || eased.size > 0;
  if (!isTold && kept === read) return null;
  const { shock } = kept,
    isNew = new Set(times.map(({ thing }) => thing)),
    isOff = new Set(drops);
  const change: Shock | null =
    shock || times.length || drops.length
      ? {
          ...(shock ?? { says: text.trim(), blocks: [], add: [], move: [], stuck: [], travel: null }),
          move: [
            ...(shock?.move ?? []).filter(({ thing }) => !isNew.has(thing) && !isOff.has(thing)),
            ...times.filter(({ thing }) => !isOff.has(thing)),
          ],
          stuck: (shock?.stuck ?? []).filter(({ thing }) => !isOff.has(thing) && !eased.has(thing)),
          blocks: (shock?.blocks ?? []).filter((block) => !told.some((one) => isAgainst(block, one))),
          gone: [...new Set([...(shock?.gone ?? []), ...drops])],
        }
      : null;
  const isNothing =
    !isTold &&
    !kept.things.length &&
    !kept.busy.length &&
    kept.travel === null &&
    !kept.wishes?.length &&
    !kept.unsure.length &&
    !kept.questions?.length &&
    !doesAnything(change);
  return {
    ...kept,
    people,
    busy: [...kept.busy.filter(({ who }) => !busy.some((one) => one.who === who)), ...busy],
    shock: doesAnything(change) ? change : null,
    unsure: isNothing
      ? [NOT_CLEAR]
      : kept.unsure.filter(
          (says) =>
            says !== NOT_CLEAR &&
            !told.some(({ who }) => isIn(says, who)) &&
            // "Beryl can sit with her from 11 until 1": when she does, it was understood.
            !(missedIn(says) && helps.some(({ who }) => isIn(says, who))),
        ),
    // Nobody has to be asked what their hours change.
    ...(told.length && kept.questions
      ? { questions: kept.questions.filter(({ says }) => !told.some(({ who }) => isIn(says, who))) }
      : {}),
    eased: [...eased.values()],
  };
}
const doesAnything = (shock: Shock | null) =>
  !!shock &&
  (shock.travel !== null ||
    [shock.add, shock.blocks, shock.move, shock.stuck, shock.gone ?? [], shock.rides ?? []].some(
      (all) => all.length > 0,
    ));
/** "my niece" is your niece on the screen. */
const nameFor = (who: string): string => {
  const name = who.trim().replace(/^(?:my|our) /i, "your ");
  return name[0]!.toUpperCase() + name.slice(1);
};

/** Is there nothing else that they have to do or be at? */
const hasTime = (day: Day, who: string, thing: Thing) =>
  !day.blocks.some(
    (one) => one.who === who && one.where === null && one.from < thing.end && one.until > thing.start,
  ) &&
  !day.things.some(
    (one) =>
      one.key !== thing.key &&
      one.state === "on" &&
      one.doer === who &&
      one.start < thing.end &&
      one.end > thing.start,
  );

/** When whoever said yes does it: at its hour, or as soon as they can when nobody set one. */
function whenFree(day: Day, who: string, thing: Thing): { start: Minute; end: Minute } | null {
  const lasts = thing.end - thing.start,
    last = (thing.due?.by ?? DAY_ENDS) - lasts,
    first = Math.max(0, thing.off?.until ?? 0);
  const starts = [
    thing.start,
    ...(thing.firm.includes("time")
      ? []
      : day.blocks.filter((one) => one.who === who).map(({ until }) => until)),
  ];
  return (
    starts
      .filter((start) => start >= first && start <= last)
      .toSorted((a, b) => (a === thing.start ? -1 : b === thing.start ? 1 : a - b))
      .map((start) => ({ start, end: start + lasts }))
      .find((then) => hasTime(day, who, { ...thing, ...then })) ?? null
  );
}

/** The day after somebody said yes. Whoever has time for all of it does it now, and with less than that they still could. */
export function easedInto(day: Day, eased: readonly Eased[], keyOf: (who: string) => string | null): Day {
  const about = new Map(eased.map((one) => [one.thing, one]));
  return {
    ...day,
    things: day.things.map((thing): Thing => {
      const now = about.get(thing.key);
      if (!now || thing.state !== "on") return thing;
      const does = now.does === undefined ? null : keyOf(now.does),
        drives = now.drives === undefined ? null : keyOf(now.drives),
        put: Thing = {
          ...thing,
          ...(now.works ? { stuck: null, off: undefined } : {}),
          ...(now.off ? { off: now.off } : {}),
          ...(now.ends ? { end: now.ends } : {}),
          ...(now.by === undefined ? {} : { due: { by: now.by, to: null, shuts: true } }),
          ...(now.off && thing.firm.includes("time")
            ? { firm: thing.firm.filter((what) => what !== "time") }
            : {}),
        };
      if (drives) {
        const lifted: Thing = { ...put, lifts: [drives] };
        return hasTime(day, drives, { ...put, start: put.start - day.travel })
          ? { ...lifted, ride: drives, stuck: null }
          : lifted;
      }
      if (!does || does === put.doer) return put;
      const open: Thing = {
        ...put,
        firm: put.firm.filter((what) => what !== "who"),
        can: [...new Set([...(put.can ?? []), does])],
        ...(put.cannot ? { cannot: put.cannot.filter((who) => who !== does) } : {}),
      };
      const then = whenFree(day, does, put);
      return then
        ? { ...handed({ ...open, ...then }, does), ...(isWayOnly(put) ? { stuck: null, ride: "lost" } : {}) }
        : // They are asked to be there for a part of it, so it is nothing that is simply left out.
          { ...open, firm: [...new Set<Firm>([...open.firm, "today"])] };
    }),
  };
}
/** Only the way there was lost, and whoever does it now has their own. */
const isWayOnly = ({ stuck, ride, where }: Thing) => stuck !== null && ride === "lost" && where !== HOME;
