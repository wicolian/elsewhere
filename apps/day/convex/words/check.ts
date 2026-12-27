// What somebody wrote has been read, by a model or by the rules. This decides what of it becomes part of the day. It is the
// same for both, because neither is to be trusted: one makes things up, and the other misunderstands.
// The browser shows what the rules make of it while somebody types, and that is the very day they get: whatever the rules
// found goes through here unchanged, down to its keys and colours.
import {
  applyShock,
  besideRules,
  choiceIn,
  easedInto,
  hasActed,
  hasDied,
  headline,
  heeded,
  HOME,
  isAsking,
  isInNews,
  isOffer,
  isOnlyThen,
  isSameNews,
  isToldAgain,
  missedIn,
  nameOf,
  nameThing,
  noTrouble,
  originOf,
  read,
  settle,
  whoIsOnlyMet,
  wishesIn,
  withWishes,
} from "day-rules";
import type { Amiss, Block, Day, Person, Reading, Shock, Thing, Told, Wanted } from "day-rules";
import type { Infer } from "convex/values";
import { PEOPLE, THINGS, TITLE_CHARS, WISHES } from "../sizes";
import type { found } from "../schema";

export type Found = Infer<typeof found>;
export type Read = { day: Day; unsure: string[]; changed: boolean };

const NAME_CHARS = 40,
  KEY_CHARS = 60,
  WHY_CHARS = 160,
  INKS = 7,
  LATEST = 36 * 60,
  MORNING = 6 * 60,
  NOON = 12 * 60,
  NOT_SURE = 5,
  TROUBLES = 12,
  FARTHEST = 240,
  MOST_EARLY = 180;
const line = (text: string, most: number) => text.replace(/\s+/g, " ").trim().slice(0, most);
const isMinute = (at: number) => Number.isInteger(at) && at >= 0 && at <= LATEST;
const isSpan = (from: number, until: number) => isMinute(from) && isMinute(until) && from < until;

/** What the rules make of somebody's words. A day that is still to come begins at 6, not in the evening they talk about it. */
export function hear(before: Day, text: string): Reading & { wishes: Wanted[] } {
  const minute = before.minute < 0 ? MORNING : before.minute;
  // While somebody types a new day there is nothing yet that could stay or wait.
  const { wishes, rest } = before.things.length ? wishesIn(before, text) : { wishes: [], rest: text };
  const said = read(rest, { minute, day: { ...before, minute } }),
    // "The boiler broke, and the man comes from 1 to 3": they said what it changes.
    heard = {
      ...said,
      unsure: said.unsure.filter(
        (one) => !said.troubles.some((why) => why.comes && why.from < one.to && why.to > one.from),
      ),
    },
    day = { ...heard.day, minute: before.minute };
  if (before.things.length || !day.things.length) return { ...heard, wishes, day };
  // Now there is a day. "I can't miss the pitch" was in no thing of it, and it is about one.
  const asked: { wish: Wanted[]; from: number; to: number }[] = [
    ...heard.unsure.filter(({ kind }) => kind === "left out"),
    ...heard.troubles,
  ].flatMap(({ from, to }) => {
    const { wishes: wish } = wishesIn(day, text.slice(from, to));
    return wish.length ? [{ wish, from, to }] : [];
  });
  if (!asked.length) return { ...heard, wishes, day };
  const isAsked = (one: { from: number; to: number }) =>
    asked.some(({ from, to }) => one.from < to && one.to > from);
  const all = asked.flatMap(({ wish }) => wish);
  return {
    ...heard,
    day,
    wishes: all.filter((one, i) => all.findIndex((a) => JSON.stringify(a) === JSON.stringify(one)) === i),
    unsure: heard.unsure.filter((one) => one.kind !== "left out" || !isAsked(one)),
    troubles: heard.troubles.filter((one) => one.acts || !isAsked(one)),
  };
}

/**
 * How far the rules got by themselves. "all": the day, and everything that went wrong with it, down to the hours. "guessed": all
 * of it, with an hour that could be another one. "left out": something nobody has made sense of yet.
 */
export function understood({ unsure, troubles, pieces }: Reading): "all" | "guessed" | "left out" {
  if (unsure.some(({ kind }) => kind === "left out") || troubles.some(({ acts }) => !acts)) return "left out";
  // How long the bus takes nobody can tell them, and a model can't either.
  const isGuessed =
    troubles.some((one) => one.isWayGuessed && !one.isByBus) ||
    pieces.some(({ guessed }) => guessed.some((what) => what !== "end"));
  return isGuessed ? "guessed" : "all";
}

/** What the rules read in it, and the keys of the things whose time was a guess that could as well have been another. */
export function byRules(
  before: Day,
  { day, shock, pieces, unsure, wishes }: ReturnType<typeof hear>,
): { found: Found; guessed: string[] } {
  const isNew =
    (all: { key: string }[]) =>
    ({ key }: { key: string }) =>
      !all.some((one) => one.key === key);
  const asked = new Set(unsure.filter(({ kind }) => kind === "guessed").map(({ from }) => from));
  const blocksOf = ({ blocks }: Day, who: string) => blocks.filter((one) => one.who === who);
  return {
    found: {
      people: day.people.filter(isNew(before.people)),
      things: day.things.filter(isNew(before.things)),
      busy: day.people
        .map(({ key: who }) => ({ who, blocks: blocksOf(day, who) }))
        .filter(({ who, blocks }) => JSON.stringify(blocks) !== JSON.stringify(blocksOf(before, who))),
      travel: day.travel === before.travel ? null : day.travel,
      shock,
      ...(wishes.length ? { wishes } : {}),
      unsure: unsure.map(({ says }) => says),
    },
    guessed: pieces.flatMap(({ from, thing }) => (thing !== null && asked.has(from) ? [thing] : [])),
  };
}

/** `text` is what they said. Who is family, and who is only there for lunch, stands nowhere else. */
export function takeIn(before: Day, found: Found, text = ""): Read {
  const { things, busy, travel, shock, unsure } = found;
  // Whose grave it is stands in the title, and that is all of it. Without a key nobody can be put next to them.
  const people = text ? found.people.filter(({ name }) => !hasDied(text, name)) : found.people;
  const left: string[] = [];
  // Somebody the day knows already is that person, whatever the reader calls them.
  const known = new Map(before.people.map(({ key }) => [key, key]));
  const all: Person[] = [...before.people];
  // A date is nobody from work, and never does your client call. A model can take them for a colleague.
  const canHelp = (name: string) => text.toLowerCase().includes(`${name.toLowerCase()} can `);
  const met = new Set(
    (text ? hear(before, text).day.people : []).flatMap(({ met, name }) =>
      met && !canHelp(name) ? [name.toLowerCase()] : [],
    ),
  );
  for (const { key, name: given, role, side: said, helps } of people) {
    const name = line(given, NAME_CHARS),
      side = met.has(name.toLowerCase()) ? "home" : said;
    const same = all.find((one) => one.name.toLowerCase() === name.toLowerCase());
    if (same) known.set(key, same.key);
    if (same || !name || role === "you") continue;
    if (all.length >= PEOPLE) {
      left.push(`There is no room for ${name}. A day holds ${PEOPLE} people at most.`);
      continue;
    }
    const own = free(key || name, all);
    known.set(key, own);
    all.push({
      ...{ key: own, name, role, side, ink: ((all.length - 1) % INKS) + 1 },
      ...(helps === false && role === "adult" ? { helps } : {}),
    });
  }
  const who = (key: string | null) => (key === null ? null : (known.get(key) ?? null));

  const fresh: Thing[] = [],
    names = new Map(before.things.map(({ key }) => [key, key]));
  const accept = (all: Found["things"]) =>
    all.flatMap((thing): Thing[] => {
      const title = line(thing.title, TITLE_CHARS),
        { start, end, place } = thing;
      if (!title) return [];
      if (!isSpan(start, end)) return (left.push(`When is "${title}"?`), []);
      if (before.things.length + fresh.length >= THINGS)
        return (left.push(`There is no room for "${title}". A day holds ${THINGS} things at most.`), []);
      const doer = thing.doer === null ? null : (who(thing.doer) ?? "you");
      const key = free(thing.key || title, [...before.things, ...fresh]);
      const own: Thing = {
        key,
        title,
        place,
        start,
        end,
        doer,
        light: thing.light,
        weight: thing.weight,
        firm: [...new Set(thing.firm)],
        state: "on",
        stuck: null,
        ...(thing.early ? { early: Math.min(thing.early, MOST_EARLY) } : {}),
        ...(thing.sure ? { sure: true } : {}),
        ...(thing.whole ? { whole: true } : {}),
        ...(thing.due && isMinute(thing.due.by) ? { due: { ...thing.due, to: who(thing.due.to) } } : {}),
        ...(thing.ours ? { ours: true } : {}),
        ...(thing.can ? { can: thing.can.flatMap((one) => who(one) ?? []) } : {}),
        ...(thing.cannot ? { cannot: thing.cannot.flatMap((one) => who(one) ?? []) } : {}),
        ...(thing.far && isMinute(thing.far.minutes)
          ? { far: { town: line(thing.far.town, NAME_CHARS), minutes: thing.far.minutes } }
          : {}),
        ...(thing.lifts ? { lifts: thing.lifts.flatMap((one) => who(one) ?? []) } : {}),
        ...(thing.off && isSpan(thing.off.from, thing.off.until)
          ? { off: { ...thing.off, why: line(thing.off.why, WHY_CHARS) } }
          : {}),
        where:
          place === "home" ? HOME : place === "online" ? "Online" : line(thing.where, TITLE_CHARS) || title,
        with: [...new Set(thing.with.map(who))].filter((one): one is string => one !== null && one !== doer),
      };
      names.set(thing.key, key);
      fresh.push(own);
      return [own];
    });
  const day: Day = {
    ...before,
    travel: wayOf(travel) ?? before.travel,
    people: all,
    things: [...before.things, ...toldApart(accept(things))],
    blocks: before.blocks.filter((one) => !busy.some(({ who: key }) => who(key) === one.who)),
  };
  const hours = busy.flatMap(({ blocks }) => blocks);
  day.blocks = [...day.blocks, ...blocksIn(day, hours, who)];
  // While they tell their day, whoever read it has heard which thing they can't miss.
  const isNews = shock !== null || before.things.length > 0;
  const trouble =
    shock && whatIsLeft(day, { ...shock, add: accept(shock.add) }, who, (key) => names.get(key) ?? null);
  const shocked = easedInto(trouble ? applyShock(day, trouble) : day, found.eased ?? [], who),
    after = heeded(shocked, trouble, isNews ? text : ""),
    // "It moved to 1 pm and I can't miss it" holds the thing itself, so a wish for the same would only repeat it.
    isHeld = (one: Wanted) => {
      if (one.kind !== "keep" || !trouble?.move.some(({ thing }) => thing === one.thing)) return false;
      const { firm = [] } = after.things.find(({ key }) => key === one.thing) ?? {};
      return one.what.every((what) => firm.includes(what));
    },
    helps = hours.flatMap((one) => who(one.who) ?? []),
    now = { ...after, people: whoIsOnlyMet(before, after, text, helps) },
    told = onlyWhatActs(before, withTroubles(before, now, trouble, text, found.noTrouble), found),
    asked = withWishes(
      told,
      wishesOf(found, who, (key) => names.get(key) ?? null).filter((one) => !isHeld(one)),
    );
  if (asked.wishes && asked.wishes.length > WISHES) {
    left.push(`That is more than I can keep in mind. A day holds ${WISHES} wishes at most.`);
    asked.wishes = asked.wishes.slice(0, WISHES);
  }
  return {
    day: asked,
    unsure: [...left, ...unsure.map((one) => line(one, WHY_CHARS))].slice(0, NOT_SURE),
    changed:
      day.things.length > before.things.length ||
      all.length > before.people.length ||
      busy.length > 0 ||
      trouble !== null ||
      !!found.eased?.length ||
      asked !== told,
  };
}

const NTH = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth"];
/** Three home visits are the first, the second and the third one. "The home visit waits" says of none of them which it is. */
function toldApart(things: Thing[]): Thing[] {
  const same = (one: Thing) => [
    ...new Set(
      things
        .filter(({ title }) => title.toLowerCase() === one.title.toLowerCase())
        .sort((a, b) => a.start - b.start)
        .map(({ key }) => originOf(key)),
    ),
  ];
  return things.map((one) => {
    const all = same(one),
      nth = NTH[all.indexOf(originOf(one.key))];
    return all.length < 2 || all.length > NTH.length || !nth || !nameThing(one).startsWith("the ")
      ? one
      : { ...one, title: line(`${nth} ${nameThing(one).slice(4)}`, TITLE_CHARS) };
  });
}

/** What stands around a thing while they first tell their day: where it was before, who asked what, and how they feel about it. */
const SMALL_TALK =
  /\b(?:moved from|asked (?:me |us )?(?:if|whether|to)|(?:haven['’]?t|have not|not) (?:answered|replied|decided)|(?:i['’]?d|i would|i) feel|instead|(?:rang|called|phoned|texted)$|\d+ ?% done)\b|% done/i;

/** "Haven't slept", "no food in the house": true, and nothing that a plan leaves unsolved. */
const isHowTheyAre = (says: string) =>
  !/\d/.test(says) &&
  /\b(?:slept|sleep|tired|exhausted|shattered|knackered|hungry|starving|eaten|nervous|anxious|scared|worried|stressed|overwhelmed|sad|lonely|grumpy|no (?:food|money)|a mess|miss (?:him|her|them)|died|passed away)\b/i.test(
    says,
  );

/**
 * Everything they say went wrong stays with the day, one by one, also what nobody can do anything about. The rules find it,
 * whoever read the rest, and it counts as acted on only when it is in what the day makes of the news. What they had to say
 * twice stays once.
 */
function withTroubles(
  before: Day,
  now: Day,
  shock: Shock | null,
  text: string,
  settled: Found["noTrouble"] = [],
): Day {
  if (!text) return now;
  const isSettled = (says: string, acts: boolean) =>
    settled.some((one) => one.acts === acts && line(one.says, WHY_CHARS) === says);
  const isFirst = !before.things.length;
  const fresh = hear(before, text)
    .troubles.map((one) => ({
      says: line(text.slice(one.from, one.to), WHY_CHARS),
      acts: one.acts,
      isIn: isInNews(one, shock),
    }))
    // What they ask for is kept as a wish, or they hear that nobody understood it. It never went wrong.
    .filter(
      ({ says, isIn }, i, all) =>
        says &&
        (isIn || !isSettled(says, false)) &&
        (isIn || !(isAsking(says) || isHowTheyAre(says) || (isFirst && SMALL_TALK.test(says)))) &&
        all.findIndex((one) => isSameNews(one.says, says)) === i,
    )
    .map(({ says, acts, isIn }, _, all) => {
      const others = all.filter((one) => !acts && one.acts).map((one) => one.says);
      return { says, acts: isIn || isSettled(says, true) || hasActed(says, shock, others) };
    });
  const had = before.troubles ?? [],
    kept = had.filter((old) => !fresh.some((one) => isToldAgain(before, old, one))),
    added = fresh.filter(({ says }) => !kept.some((one) => isSameNews(one.says, says)));
  return added.length ? { ...now, troubles: [...kept, ...added].slice(-TROUBLES) } : now;
}

/** Somebody who knows life has read all of it, so whatever changes nothing now is no trouble either. */
const onlyWhatActs = (before: Day, now: Day, { eased }: Found): Day =>
  eased && now.troubles
    ? { ...now, troubles: now.troubles.filter((one) => one.acts || before.troubles?.includes(one)) }
    : now;

/** What the rules were sure of stays as it is. A model adds what they left out, and settles the times they had to guess. */
export function mergeReadings({ found: sure, guessed }: ReturnType<typeof byRules>, more: Found): Found {
  const isSame = (a: Found["things"][number], b: Found["things"][number]) =>
    a.key === b.key || a.title.toLowerCase() === b.title.toLowerCase();
  const isKnown = (one: Found["things"][number]) =>
    sure.things.some(
      (known) => isSame(known, one) || (known.start === one.start && !guessed.includes(known.key)),
    );
  return {
    people: [...sure.people, ...more.people],
    things: [
      ...sure.things.map((known) => {
        const better = guessed.includes(known.key)
          ? more.things.find((one) => isSame(known, one) && isSpan(one.start, one.end))
          : undefined;
        return better ? { ...known, start: better.start, end: better.end } : known;
      }),
      ...more.things.filter((one) => !isKnown(one)),
    ],
    ...{ busy: sure.busy, travel: sure.travel, shock: sure.shock ?? more.shock },
    ...(sure.wishes ? { wishes: sure.wishes } : {}),
    unsure: more.unsure,
  };
}

/** "I have a fever and I can't miss the meeting": a model writes down the fever. What has to stay is never lost on the way. */
export function stillKept(before: Day, read: Found, text: string): Found {
  if (read.questions?.length) return read;
  const { wishes = [], shock } = read,
    said = new Set(wishes.map((one) => ("thing" in one ? one.thing : null))),
    gone = new Set(shock?.gone);
  const more = hear(before, text).wishes.filter(
    (one) => one.kind === "keep" && !said.has(one.thing) && !gone.has(one.thing),
  );
  return more.length ? { ...read, wishes: [...wishes, ...more] } : read;
}

/**
 * The day they saw while they typed is the day they get, whoever reads the words again. The rules' reading stands, and a model
 * only adds to what the page said was still open. When that would leave a day nobody can save, and without it somebody
 * could, it stays open: a wrong guess must not cost them the day.
 */
export function asShown(before: Day, text: string, told: Told, wrong: readonly Amiss[]): Found {
  const heard = hear(before, text);
  return { ...asBoth(before, text, told, wrong, heard), noTrouble: noTrouble(text, told, heard) };
}
function asBoth(
  before: Day,
  text: string,
  told: Told,
  wrong: readonly Amiss[],
  heard: ReturnType<typeof hear>,
): Found {
  const { found: rules } = byRules(before, heard);
  const { told: more, wrong: amiss, read: answered } = besideRules(text, told, wrong, heard);
  const { day } = takeIn(before, { ...rules, shock: null, wishes: [] }, text),
    extra = settle(day, text, more, amiss);
  // Every way takes longer when the car is gone, as far as the rules know. Whoever read more of it says what it comes to.
  const isWayRead =
    extra.shock !== null &&
    heard.troubles.some((one) => one.isWayGuessed && answered.some(({ from }) => from === one.from));
  const sure: Found =
    isWayRead && rules.shock ? { ...rules, shock: { ...rules.shock, travel: null } } : rules;
  const isRead = (span: { from: number; to: number }) =>
    answered.some((one) => one.from < span.to && one.to > span.from);
  /** "I did not understand: the train is cancelled", when the rules did. */
  const isActedOn = (missed: string | null | undefined) =>
    !!missed && heard.troubles.some((one) => one.acts && isSameNews(text.slice(one.from, one.to), missed));
  const both: Found = {
    people: [...sure.people, ...extra.people],
    things: [
      ...sure.things,
      ...extra.things.filter(
        ({ title, start }) =>
          !sure.things.some((one) => one.start === start && one.title.toLowerCase() === title.toLowerCase()),
      ),
    ],
    busy: [...sure.busy, ...extra.busy.filter(({ who }) => !sure.busy.some((one) => one.who === who))],
    travel: extra.travel ?? sure.travel,
    shock: sure.shock && extra.shock ? together(sure.shock, extra.shock) : (sure.shock ?? extra.shock),
    ...(sure.wishes || extra.wishes ? { wishes: [...(sure.wishes ?? []), ...(extra.wishes ?? [])] } : {}),
    unsure: [
      ...heard.unsure
        .filter(
          (one) => one.kind === "left out" && !isRead(one) && !isOffer(told, text.slice(one.from, one.to)),
        )
        .map(({ says }) => says),
      ...extra.unsure.filter((says) => !isActedOn(missedIn(says))),
    ],
    questions: extra.questions,
  };
  // Where the rules got stuck, the parts they did get are often wrong as well. Whoever is left with less to ask read it better.
  const whole = settle(before, text, told, wrong);
  // Two things that the rules took for one are wrong however little they ask.
  if (areTwo(rules, whole)) return whole;
  // And what they left out was often the word that says what the rest of it means: "normally", "instead", "3 home visits".
  if (heard.unsure.some(({ kind }) => kind === "left out") && !isShort(text, whole, heard)) return whole;
  const best = heard.unsure.length && asks(whole) < asks(both) ? whole : both;
  return [best, both, rules].find((one) => !isHopeless(before, one, text)) ?? best;
}
/** Something that the rules put on the day is among what the model made nothing of. */
const isShort = (text: string, { unsure }: Found, { pieces }: Reading) =>
  unsure.some((says) => {
    const missed = missedIn(says),
      from = missed ? text.indexOf(missed) : -1;
    return (
      from >= 0 &&
      pieces.some((one) => one.thing !== null && one.from < from + missed!.length && one.to > from)
    );
  });
const asks = ({ unsure, questions }: Found) => unsure.length + (questions?.length ?? 0);
/** "Standup 10 design crit" can be two things: the 10 is an hour then. "Post 12 orders" is one. */
const hoursInside = ({ things }: Found) =>
  things.flatMap(({ title }) => /\S (\d{1,2}) \p{L}/u.exec(title)?.[1] ?? []).map((hour) => +hour * 60);
export const mayBeTwo = (rules: Found) => hoursInside(rules).length > 0;
/** They are when whoever read all of it found something at that hour. */
const areTwo = (rules: Found, whole: Found) =>
  hoursInside(rules).some((hour) =>
    whole.things.some(
      ({ start }) => start % NOON === hour % NOON && !rules.things.some((one) => one.start === start),
    ),
  );

const isHopeless = (before: Day, found: Found, text: string) =>
  choiceIn(takeIn(before, found, text).day) !== null;
/** What went wrong, read so that nobody can save the day. When the rules understood all of it and see a way, that is what they meant. */
export function mildest(before: Day, read: Found, text: string): Found {
  if (!isHopeless(before, read, text)) return read;
  const { found: rules } = byRules(before, hear(before, text));
  return rules.shock && !rules.unsure.length && !isHopeless(before, rules, text) ? rules : read;
}

/**
 * A trouble that the careful reader left out, and that the rules understand: "the 5:40 train is cancelled", next to a broken
 * ankle. It goes wrong as well, and nobody is told that it was not understood.
 */
export function hearMissed(before: Day, read: Found, text = ""): Found {
  const heard = read.unsure.reduce((all: Found, says): Found => {
    const missed = missedIn(says),
      more = missed && newsIn(before, all, missed);
    if (!more) return all;
    return {
      ...withShock(all, more.shock),
      unsure: all.unsure.flatMap((one) => (one === says ? more.guesses : [one])),
    };
  }, read);
  // "And Bruno can only talk at 5" is easily lost next to a car that broke down.
  return hear(before, text).troubles.reduce((all: Found, one): Found => {
    const says = text.slice(one.from, one.to);
    if (!isOnlyThen(says)) return all;
    const more = isInNews(one, all.shock) ? null : newsIn(before, all, says);
    return withoutDoubt(before, more ? withShock(all, more.shock) : all);
  }, heard);
}
/** "Bruno can only talk at 5" is easily taken for "Bruno is busy from 5" as well. The hour of the call is what they said. */
function withoutDoubt(before: Day, all: Found): Found {
  if (!all.shock) return all;
  const { move, blocks } = all.shock,
    things = new Map([...before.things, ...all.things].map((one) => [one.key, one]));
  const isMet = ({ who, from, until }: Block) =>
    move.some(({ thing, start, end }) => {
      const met = things.get(thing);
      return start < until && end > from && (met?.doer === who || met?.with.includes(who));
    });
  const left = (some: Block[]) => some.filter((one) => !isMet(one));
  return {
    ...all,
    busy: all.busy.map((one) => ({ ...one, blocks: left(one.blocks) })),
    shock: { ...all.shock, blocks: left(blocks) },
  };
}
/** What the rules make of a sentence on the day that was read. Null when it is more than news, or not understood in full. */
function newsIn(before: Day, all: Found, said: string): { shock: Shock; guesses: string[] } | null {
  const { day } = takeIn(before, { ...all, shock: null, wishes: [] }),
    heard = hear(day, said),
    { people, things, busy, travel, shock, wishes } = byRules(day, heard).found;
  const isMore = people.length || things.length || busy.length || travel !== null || wishes?.length;
  if (!shock || isMore || heard.unsure.some(({ kind }) => kind === "left out")) return null;
  return { shock, guesses: heard.unsure.map((guess) => guess.says) };
}
const withShock = (all: Found, shock: Shock): Found => ({
  ...all,
  shock: all.shock ? together(all.shock, shock) : shock,
});
/** Two that happened at once. What the second says about a thing is more than that you can't get there. */
function together(one: Shock, two: Shock): Shock {
  const hit = new Set([...two.stuck, ...two.move].map(({ thing }) => thing)),
    isLeft = ({ thing }: { thing: string }) => !hit.has(thing);
  return {
    // Both readers can bring the same trouble, each in words of its own.
    says: headline(one.says, two.says),
    blocks: [...one.blocks, ...two.blocks],
    add: [...one.add, ...two.add],
    move: [...one.move.filter(isLeft), ...two.move],
    stuck: [...one.stuck.filter(isLeft), ...two.stuck],
    travel: one.travel === null ? two.travel : Math.max(one.travel, two.travel ?? 0),
    rides: [...(one.rides ?? []).filter((thing) => !hit.has(thing)), ...(two.rides ?? [])],
    gone: [...(one.gone ?? []), ...(two.gone ?? [])],
  };
}

type Find = (key: string) => string | null;
const wayOf = (minutes: number | null) =>
  minutes !== null && minutes >= 0 && minutes <= FARTHEST ? Math.round(minutes) : null;

/** What they ask for about people and things there are, and hours there are. */
const wishesOf = ({ wishes = [] }: Found, who: Find, what: Find): Wanted[] =>
  wishes.flatMap((one): Wanted[] => {
    if (one.kind === "spare") return who(one.who) ? [{ ...one, who: who(one.who)! }] : [];
    if (one.kind === "keep" || one.kind === "wait")
      return what(one.thing) ? [{ ...one, thing: what(one.thing)! }] : [];
    if (one.kind === "free") return isSpan(one.from, one.until) ? [one] : [];
    return one.kind === "home" && !isMinute(one.from) ? [] : [one];
  });

/** The hours that people of this day can't, under keys that nobody has yet. */
function blocksIn(day: Day, blocks: Block[], who: Find): Block[] {
  const taken = [...day.blocks];
  return blocks.flatMap((block) => {
    const key = who(block.who);
    if (key === null || !isSpan(block.from, block.until)) return [];
    const why = line(block.why, WHY_CHARS) || `${nameOf(day, key)} can't.`;
    const own = {
      ...block,
      who: key,
      key: free(block.key || "told", taken),
      where: block.where && line(block.where, TITLE_CHARS),
      ...(block.not ? { not: line(block.not, TITLE_CHARS) } : {}),
      why,
    };
    taken.push(own);
    return [own];
  });
}

/** The part of a shock that is about people and things there are. Null when that is nothing. */
function whatIsLeft(day: Day, shock: Shock, who: Find, what: Find): Shock | null {
  const blocks = blocksIn(day, shock.blocks, who);
  const about = <T extends { thing: string }>(all: T[]) =>
    all.flatMap((one) => (what(one.thing) === null ? [] : [{ ...one, thing: what(one.thing)! }]));
  const move = about(shock.move).filter(({ start, end }) => isSpan(start, end));
  const stuck = about(shock.stuck).map(({ thing, why }) => ({
    thing,
    why: line(why, WHY_CHARS) || "It can't happen.",
  }));
  const travel = wayOf(shock.travel);
  const rides = (shock.rides ?? []).flatMap((one) => what(one) ?? []);
  const gone = (shock.gone ?? []).flatMap((one) => what(one) ?? []);
  // What broke and brings somebody to the door changes nothing else: that visit is a stop of the day already.
  const isOnlyTold =
    ![shock.blocks, shock.move, shock.stuck, shock.gone ?? []].some((all) => all.length) &&
    shock.travel === null;
  if (!isOnlyTold && ![gone, blocks, move, stuck, shock.add].some((all) => all.length) && travel === null)
    return null;
  return {
    says: line(shock.says, WHY_CHARS) || "My day just changed.",
    blocks,
    add: shock.add,
    move,
    stuck,
    travel,
    ...(rides.length ? { rides } : {}),
    ...(gone.length ? { gone } : {}),
  };
}

/** A key nobody has yet, that a model can still make sense of. */
export function free(words: string, taken: { key: string }[]): string {
  const base =
    words
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, KEY_CHARS) || "one";
  let key = base;
  for (let n = 2; taken.some((one) => one.key === key); n++) key = `${base}-${n}`;
  return key;
}
