// What a planner says for its plan: what it stands for, and the one thing that matters in it. Its own words, chosen by what is
// true of the plan. The page writes them and the server says them, so both make them here, out of the same day.
import {
  agree,
  clock,
  doesThing,
  doThing,
  forItsName,
  inside,
  isOutdone,
  list,
  measure,
  nameOf,
  nameThing,
  originOf,
  promiseBeside,
  TEMPERS,
  upper,
  wayIn,
} from "day-rules";
import type { Day, Measure, TemperKey, Thing } from "day-rules";
import { decision, goneBefore, itStays } from "../../src/pages/day/trade";

/** As much of a plan as this takes. `untrue`: why it is not what its name says, once somebody has looked. */
export type Made = {
  changes: { thing: string }[];
  letters: { to: string; asks: boolean }[];
  untrue: string | null;
};

type Named = { key: TemperKey; day: Day };
/**
 * Why a plan is not what its planner believes in, next to the others on the table. Stricter than the rules: they are content
 * when nobody could do better, and whoever believes in something says so all the same when it did not happen.
 */
export function missedBeside(real: Day, mine: Named, all: readonly Named[]): string | null {
  const missed = promiseBeside(real, mine, all);
  if (missed && isNoFault(mine.key, missed) && isOutdone(real, mine, all))
    return "Another plan gives up less.";
  if (missed || mine.key !== "big" || real.wishes?.length) return missed;
  return measure(real, mine.day).keptBig ? null : "The big one is not as it was.";
}

/** A promise that nobody could keep is not broken by whoever breaks the fewest. Whether that is so, `compare.ts` has seen. */
const isNoFault = (key: string, untrue: string) =>
  (key === "keep" || key === "people") && untrue.includes("whatever you do");
/** Is it what its planner believes in? As far as the plan alone can tell, and then next to the others. */
function keepsWord(key: TemperKey, real: Day, m: Measure, { untrue }: Pick<Made, "untrue">): boolean {
  if (untrue && !isNoFault(key, untrue)) return false;
  // What they asked for themselves breaks nobody's word, and how much has to go shows only next to the others.
  if (real.wishes?.length || !m.changed || key === "people" || key === "quiet") return true;
  // Nobody cheers about a kept promise on the day of a missed exam.
  if (key === "keep") return m.gaveUpBig < 2;
  return key === "big" ? m.keptBig : TEMPERS.find((one) => one.key === key)!.keeps(m);
}
export const stands = (key: string, real: Day, day: Day, made: Pick<Made, "untrue">): boolean =>
  keepsWord(key as TemperKey, real, measure(real, day), made);

const SAD =
  /\b(?:funerals?|graves?|graveside|cemetery|crematorium|cremation|burial|memorial|the wake|died|passed away|death|hospice|undertaker)\b/i;
/** Nobody jokes, and no two planners quarrel, on the day somebody goes to a grave. */
export const isSad = ({ things, blocks }: Day): boolean =>
  things.some(({ title, stuck }) => SAD.test(title) || SAD.test(stuck ?? "")) ||
  blocks.some(({ why }) => SAD.test(why));

const NUMBERS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];
const count = (n: number) => NUMBERS[n] ?? String(n);
/** Longer than this and nobody listens to the end. */
const LONG = 64;

const TONIGHT = 17 * 60;
/** What there is to say about a plan. Every one of these is read off the day. */
function factsOf(key: TemperKey, real: Day, day: Day, made: Made) {
  const m = measure(real, day);
  const touched = new Set(made.changes.map(({ thing }) => originOf(thing)));
  const pairs = real.things
    .filter((was) => was.state === "on" && !was.light)
    .flatMap((was) => {
      const now = day.things.find((one) => one.key === was.key);
      return now ? [{ was, now }] : [];
    });
  const lost = pairs.filter(({ now }) => now.state !== "on" && touched.has(originOf(now.key)));
  /** Small things count as well, before anybody says that not one is cancelled. */
  const isAnyLost =
    lost.length > 0 ||
    real.things.some(
      (was) =>
        (was.state !== "on" && was.start >= real.minute) ||
        day.things.find((one) => one.key === was.key)?.state !== "on",
    );
  const isDear = (who: string | null) =>
    day.people.some((p) => p.key === who && p.side === "home" && (p.role === "adult" || p.role === "child"));
  const dear = ({ doer, with: others }: Thing) => [doer, ...others].some(isDear);
  const helps = day.things
    .filter((t) => t.state === "on" && t.doer && t.doer !== "you" && touched.has(originOf(t.key)))
    .filter((t) => real.things.find((was) => originOf(was.key) === originOf(t.key))?.doer !== t.doer)
    .sort((a, b) => b.end - b.start - (a.end - a.start));
  const names = (those: Thing[]) => list(those.map(nameThing));
  const big = pairs.find(({ was, now }) => was.weight === 3 && now.state === "on");
  return {
    m,
    /** One each: "Dad looks after Leo". */
    helps: [...new Map(helps.map((t) => [t.doer, upper(doesThing(day, t))])).values()],
    helpers: [...new Set(helps.map(({ doer }) => nameOf(day, doer)))],
    lost: lost.map(({ now }) => now),
    before: goneBefore(real, day),
    isAnyLost,
    lostPeople: lost.map(({ now }) => now).filter(dear),
    names,
    lostTonight: lost.map(({ now }) => now).filter(({ start }) => start >= TONIGHT),
    bigStays: big ? whereIs(big, day) : null,
    isBigTouched: pairs.some(({ was }) => was.weight === 3) && !m.keptBig,
    online: pairs.find(
      ({ was, now }) => now.state === "on" && now.place === "online" && was.place !== "online",
    )?.now,
    together: pairs
      // Picking somebody up is an errand, and no time with them.
      .filter(({ now }) => now.state === "on" && dear(now) && !doThing(now))
      .sort((a, b) => b.was.weight - a.was.weight)[0]?.now,
    knows: made.letters.map(({ to }) => inside(nameOf(day, to))),
    /** Called off although nothing was wrong with it, for the sake of the name. That is never left unsaid. */
    given: forItsName(key, real, day)?.says.replace(/^[^,]+, /, "") ?? null,
    decision: decision(real, day),
  };
}
/** "The big pitch stays at 11:30 am", and only when that is where it was. */
const whereIs = ({ was, now }: { was: Thing; now: Thing }, day: Day) =>
  now.start === was.start
    ? itStays(now, day)
    : `${upper(nameThing(now))} ${agree(now, "moves")} to ${clock(now.start)}`;
type Facts = ReturnType<typeof factsOf>;

/** The last one who said no today. They are in the day as somebody who can't, about one thing. */
export function saidNo({ blocks, people }: Day): string | null {
  const who = blocks.findLast(({ about, why }) => about !== undefined && / said no\.$/.test(why))?.who;
  return people.find(({ key }) => key === who)?.name ?? null;
}

type Says = {
  /** What it stands for */
  first: string;
  /** The same, after somebody said no */
  after(who: string): string;
  /** The one thing that matters, when the plan is what it believes in */
  did(facts: Facts): string;
  /** And when it is not: it says so itself */
  couldnt(facts: Facts): string;
};
const willNot = (f: Facts, those: Thing[]) => `${upper(f.names(those))} won’t happen today`;
const waits = (f: Facts, those: Thing[]) =>
  `${upper(f.names(those))} ${those.length > 1 ? "wait" : agree(those[0]!, "waits")} for another day`;
/** "Only lunch goes" would forget what went before it. */
const alsoGone = (f: Facts) =>
  `${upper(f.names(f.before))} ${verb(f.before, "is", "are")} already off. ${
    f.lost.length ? `${upper(f.names(f.lost))} ${verb(f.lost, "goes", "go")} too` : "Nothing else goes"
  }.`;
const verb = (those: Thing[], one: string, more: string) => (those.length > 1 ? more : agree(those[0]!, one));
const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);
const SAYS: Record<TemperKey, Says> = {
  ask: {
    first: "That’s what people are for!",
    after: (who) => `${who} can’t? Somebody else can!`,
    did: ({ helps }) => (helps.length ? `${helps.slice(0, 2).join(", and ")}.` : "You carry less today."),
    couldnt: () => "I couldn’t, and it hurts! Nobody takes anything off you here.",
  },
  keep: {
    first: "All aboard!",
    after: (who) => `${who} can’t, and the day still runs!`,
    did: (f) =>
      f.before.length
        ? alsoGone(f)
        : f.lost.length
          ? `Only ${f.names(f.lost)} won’t run today.`
          : f.isAnyLost
            ? "Nothing big is cancelled."
            : "Not one thing is cancelled.",
    couldnt: (f) =>
      f.lost.length
        ? `I couldn’t keep them all. ${upper(f.names(f.lost))} won’t run today.`
        : "I couldn’t keep them all, and I can’t look at my watch.",
  },
  big: {
    first: "Eyes on the prize!",
    after: (who) => `${who} is out. We play on!`,
    did: (f) =>
      [
        f.bigStays ? `${f.bigStays}.` : "No big match today, so I kept the rest in shape.",
        f.bigStays &&
          f.lost[0] &&
          !f.given &&
          `${upper(nameThing(f.lost[0]))} ${f.lost[0].place === "clinic" && !/\bdentist\b/i.test(f.lost[0].title) ? "gets a new date" : agree(f.lost[0], "sits") + " this one out"}.`,
      ]
        .filter(Boolean)
        .join(" "),
    couldnt: ({ decision }) => `I dropped the ball.${decision ? ` ${decision}.` : ""}`,
  },
  quiet: {
    first: "Shh.",
    after: (who) => `${who} said no. Shh, no fuss.`,
    did: ({ knows }) =>
      !knows.length
        ? "Not one message goes out."
        : knows.length < 3
          ? `Only ${list(knows)} ${knows.length > 1 ? "have" : "has"} to know.`
          : `${count(knows.length)} people have to know. Not one more.`,
    couldnt: ({ knows }) =>
      `I couldn’t. ${count(knows.length)} ${knows.length === 1 ? "person has" : "people have"} to know. What a crowd.`,
  },
  home: {
    first: "Kettle’s on.",
    after: (who) => `${who} can’t. Keep your slippers on.`,
    did: ({ online }) =>
      `You don’t have to go out again today.${online ? ` ${upper(nameThing(online))} ${agree(online, "comes")} to your sofa.` : ""}`,
    couldnt: ({ m }) =>
      `I couldn’t. You still have to go out${m.trips > 1 ? `, ${times(m.trips)}` : ""}. In shoes!`,
  },
  room: {
    first: "Breathe.",
    after: (who) => `${who} can’t. That’s all right. Breathe.`,
    did: ({ m }) => `There’s ${m.slack >= 60 ? "an hour" : "half an hour"} of nothing around everything now.`,
    couldnt: ({ m }) =>
      m.slack
        ? `I couldn’t. ${m.slack} minutes was all the air I found.`
        : "I couldn’t. Two things still sit back to back.",
  },
  evening: {
    first: "Shoes on, darling!",
    after: (who) => `${who} can’t, darling. Tonight still can.`,
    did: (f) =>
      `You’re done by ${clock(f.m.endsAt)}.${f.lostTonight.length && !f.given ? ` ${waits(f, f.lostTonight)}.` : ""}`,
    couldnt: ({ m }) => `I couldn’t, darling. This day goes on until ${clock(m.endsAt)}.`,
  },
  people: {
    first: "Meetings don’t hug back, love.",
    after: (who) => `${who} can’t, and that’s all right, love.`,
    did: (f) =>
      f.together
        ? `${upper(nameThing(f.together))} still ${agree(f.together, "happens")}.`
        : "Work can wait its turn.",
    couldnt: (f) =>
      f.lostPeople.length
        ? `I couldn’t, love. ${willNot(f, f.lostPeople)}.`
        : "I couldn’t keep everybody, love.",
  },
};

/** The whole of it, about seven seconds. */
export function pitch(key: string, real: Day, day: Day, made: Made): string {
  // On a day of your own each planner has thought of its plan itself, and says so.
  const theirs = wayIn(real, day);
  if (theirs) return ended(theirs.says);
  // You have changed it, so its words are about another plan. What a sample day jokes about means nothing here.
  if (day.friend) return ended(plainly(real, day));
  const temper = key as TemperKey,
    says = SAYS[temper],
    facts = factsOf(temper, real, day, made);
  if (isSad(real))
    return [`${inShort(key, real, day, made)}.`, facts.decision && `${facts.decision}.`]
      .filter((one, i, all) => one && all.indexOf(one) === i)
      .join(" ");
  // What today is about is never given up without a word.
  const isNamed = facts.lost.some(({ weight }) => weight === 3) && temper === "keep";
  const big =
    facts.isBigTouched && temper !== "big" && !isNamed && facts.decision ? `${facts.decision}.` : null;
  if (!keepsWord(temper, real, facts.m, made)) {
    const own = says.couldnt(facts);
    return big && !own.includes(big) && own.length < LONG ? `${own} ${big}` : own;
  }
  const said = saidNo(real),
    // "Dad is out" is not true of somebody who said no to lunch and has Leo all the same.
    no =
      said && day.things.some(({ state, doer }) => state === "on" && nameOf(day, doer) === said)
        ? null
        : said,
    own = says.did(facts);
  const isSaid =
    (big && own.includes(big)) ||
    (facts.online && own.includes("sofa") && facts.decision?.startsWith(upper(nameThing(facts.online))));
  return [no ? says.after(no) : says.first, own, facts.given && `${upper(facts.given)}.`, !isSaid && big]
    .filter((one, i, all) => one && all.indexOf(one) === i)
    .join(" ");
}

/** What is different now, and nothing else. */
const plainly = (real: Day, day: Day) => decision(real, day) ?? "The day works like this too";

const ended = (says: string) => (/[.!?]$/.test(says) ? says : `${says}.`);

/** The same in a few words, for a line in a list: what makes this plan its own. */
export function inShort(key: string, real: Day, day: Day, made: Made): string {
  const theirs = wayIn(real, day);
  if (theirs) return theirs.says.replace(/[.]$/, "");
  if (day.friend) return plainly(real, day);
  const temper = key as TemperKey,
    f = factsOf(temper, real, day, made);
  const { m, knows } = f,
    isKept = keepsWord(temper, real, m, made);
  switch (temper) {
    case "ask":
      return !isKept
        ? "Couldn’t find anybody to help"
        : f.helps.length > 1
          ? `${list(f.helpers)} help out`
          : (f.helps[0] ?? "You carry less");
    case "keep":
      return !f.lost.length
        ? f.before.length
          ? "Nothing else is cancelled"
          : f.isAnyLost
            ? "Nothing big is cancelled"
            : "Nothing is cancelled"
        : isKept
          ? f.before.length
            ? `${upper(f.names(f.lost))} ${verb(f.lost, "goes", "go")} too`
            : f.lost.length > 2
              ? `Only ${f.lost.length} things are cancelled`
              : `Only ${f.names(f.lost)} ${f.lost.length > 1 ? "are" : agree(f.lost[0]!, "is")} cancelled`
          : `Couldn’t keep ${f.names(f.lost)}`;
    case "big":
      return isKept
        ? f.bigStays
          ? f.bigStays
          : "Nothing big today"
        : `Couldn’t: ${f.decision?.replace(/^The /, "the ") ?? "it had to move"}`;
    case "quiet":
      return !knows.length
        ? "Nobody has to know"
        : `${isKept ? "" : "Still, "}${isKept ? count(knows.length) : count(knows.length).toLowerCase()} ${knows.length > 1 ? "people have" : "person has"} to know`;
    case "home":
      return isKept ? "You stay in" : `You still go out ${times(m.trips)}`;
    case "room":
      return isKept
        ? `${m.slack >= 60 ? "An hour" : "Half an hour"} around everything`
        : m.slack
          ? `Only ${m.slack} minutes of air`
          : "No air at all this time";
    case "evening":
      return isKept ? `Done by ${clock(m.endsAt)}` : `Still busy until ${clock(m.endsAt)}`;
    case "people":
      return isKept
        ? f.together
          ? `${upper(nameThing(f.together))} still ${agree(f.together, "happens")}`
          : "Work gives way"
        : `Couldn’t keep ${f.names(f.lostPeople)}`;
  }
}
