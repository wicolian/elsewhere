// Bad news about people: who is late, held up, away, ill or off school, and who looks after a child then.
import { kindOf } from "../kinds.ts";
import { literal } from "../literal.ts";
import { inThing, isAhead } from "../problems.ts";
import { HOME } from "../types.ts";
import type { Minute, Person, Thing } from "../types.ts";
import { clock, upper } from "../words.ts";
import { MIDNIGHT, NOON, RIDE_MINUTES } from "./clause.ts";
import type { Clause } from "./clause.ts";
import { FETCH_NOW, HURT, ILL, OFF_SCHOOL, OVERSLEPT, RIDE, SCHOOL, THEIR_RIDE } from "./sounds.ts";
import type { Time } from "./times.ts";
import { isAway } from "./wrong-places.ts";

const EVENING = 18 * 60;
/** What stands before "ill" when people leave themselves out: "still feeling a bit". */
const LEFT_OUT_WORDS = new Set(
  (
    "still really so very a an the bit got have has had been being feeling feel feels woke up with think just now this morning today last night all am and but also bad badly terrible awful horrible nasty " +
    "coming down totally completely pretty quite super proper turns out seem to it's actually sorry well not mild raging high possible probably maybe suspected oh no ugh then stomach head some kind of food"
  ).split(" "),
);
/** "My fever is back" and "back has gone" are about you. Whoever else is ill is not. */
const IS_YOURS =
  /^(?:fever|temperature|flu|cold|cough|covid|migraine|headache|head|back|knee|ankle|foot|leg|arm|wrist|hand|finger|toe|shoulder|hip|neck|ribs?|hamstring|throat|voice|stomach|tummy|belly|tooth|eye|ear|chest|body|it|this|that|today|everything|asthma|hangover|period|allergy|allergies)$/;
export const SITTER =
  /(?<!\b(?:cat|dog|pet|house|plant)[ -])\b(?:babysitter|sitter|nanny|childminder|au pair)\b/;
/** Whoever minds a child while you work, and not only while you are out for the evening. */
const BY_DAY = /\b(?:nanny|childminder|au pair)\b/;
/** What is late, and you with it. */
const BRINGS_YOU = /^(?:i|we|flight|plane|ferry|boat|taxi|cab|uber|lift|coach|alarm)$/;

/** Nothing before you are up can happen. */
export function overslept(c: Clause): boolean {
  const [time] = c.times;
  if (!time) return late(c);
  const { minute, sure } = time.start;
  // People wake up in the morning, unless it is 2.
  const up = !sure && minute < 5 * 60 ? minute + NOON : minute;
  c.why = `You overslept until ${clock(up)}.`;
  // They write it when they are up: the gym at seven was slept through all the same.
  const slept = c.day.things
    .filter((t) => t.state === "on" && inThing(t, "you") && t.start < up)
    .map((t) => t.start);
  return c.block(c.people.you, Math.min(c.now, up - 5, ...slept), Math.max(up, c.now + 5), null);
}

export function late(c: Clause): boolean {
  const minutes = c.length() ?? 30,
    who = c.somebody();
  // A dentist they never told us about is late: that alone does not keep them from lunch.
  if (
    who.role === "you" &&
    c.subject &&
    !IS_YOURS.test(c.subject) &&
    !RIDE.test(c.subject) &&
    !BRINGS_YOU.test(c.subject)
  )
    return false;
  // "Flight delayed until 8": no thing we know, and an hour.
  const until = c.times.find((t) => t.role === "until");
  if (until) return c.block(who, c.now, c.settled(until, c.now, undefined, 5), null);
  if (!c.length()) c.guess("You did not say how late. I took half an hour.");
  // Late for the next thing, also when that is still hours away.
  const [next] = c.day.things
    .filter((t) => t.state === "on" && inThing(t, who.key) && t.start >= c.now)
    .sort((a, b) => a.start - b.start);
  // Whoever got up late is up by lunch.
  const isFar = !next || (OVERSLEPT.test(c.low) && next.start > c.now + 2 * 60);
  // Late is late for something: with a meeting at ten, two hours late is twelve, whatever time it is now. Until then they are
  // on their way, so what needs no way still goes on.
  if (!isFar && who.role === "you" && isAway(next))
    return c.block(who, Math.max(c.day.minute, 0), next.start + minutes, null, null);
  return c.block(who, c.now, (!isFar && next.start > c.now + minutes ? next.start : c.now) + minutes, null);
}

/** Rob is late, not you. What you do with him alone starts when he is there. The others start without him. */
export function lateGuest(c: Clause): boolean {
  const who = c.named(),
    minutes = c.length() ?? 30;
  if (!who || who.role === "you") return false;
  const named = c.thing(null, { onlyByName: true });
  // "Fi's train is late" is about meeting Fi, and not about your own train.
  const next =
    c.day.things
      .filter((t) => t.state === "on" && isAhead(c.day, t) && inThing(t, who.key))
      .sort((a, b) => a.start - b.start)[0] ?? named;
  if (!next) return false;
  if (!c.length()) c.guess(`You did not say how late ${c.nameIn(who)} is. I took half an hour.`);
  if (next.doer === who.key || next.with.length > 1) return c.block(who, c.now, next.start + minutes, null);
  return c.reschedule(next, next.start + minutes, next.end + minutes);
}

export function held(c: Clause): boolean {
  const who = c.somebody(),
    until = c.times.at(-1);
  // Somebody else in another town is not back in an hour.
  if (!until && !c.length() && who.role !== "you" && /\b[Ss]tuck in (?:the )?\p{Lu}/u.test(c.said))
    return c.block(who, c.now, MIDNIGHT, null);
  const end = until ? untilTheyCome(c, who, until) : c.now + (c.length() ?? 60);
  if (!until && !c.length()) c.guess("You did not say for how long. I took one hour.");
  const where = /\b(?:work|office)\b/.test(c.low)
    ? who.role === "you"
      ? "Office"
      : `${who.name}'s work`
    : /\bairport\b/.test(c.low)
      ? "Airport"
      : /\bhome\b/.test(c.low)
        ? HOME
        : null;
  return c.block(who, c.now, end, where);
}

/** "Ade can't make it until 10", with drinks at nine, is ten in the evening. */
function untilTheyCome(c: Clause, who: Person, until: Time): Minute {
  const at = c.settled(until, c.now + 60, undefined, 60);
  const next = c.day.things.find(
    (t) => t.state === "on" && isAhead(c.day, t) && who.role !== "you" && inThing(t, who.key),
  );
  return next &&
    !until.start.sure &&
    at <= next.start &&
    at + NOON > next.start &&
    at + NOON <= MIDNIGHT &&
    c.says(who)
    ? at + NOON
    : at;
}

/** Dad can't make lunch: he is not there while it is on. When nothing is said, he is not there all day. */
export function away(c: Clause): boolean {
  const taught = c.taught(),
    who = c.named();
  if (taught) return c.stuck(taught);
  const isThen = ({ start }: Thing) => c.times.some((time) => time.start.minute % NOON === start % NOON);
  // "Omar can't do 1" is about what you have with Omar at one.
  const thing =
    c.thing(null, { onlyByName: true }) ??
    (c.called === null ? null : c.thing()) ??
    c.day.things.find(
      (t) =>
        t.state === "on" &&
        isAhead(c.day, t) &&
        who !== null &&
        who.role !== "you" &&
        inThing(t, who.key) &&
        isThen(t),
    ) ??
    null;
  if (!who || who.role === "desk") return thing !== null && c.stuck(thing);
  if (who.role === "you") return thing ? c.stuck(thing) : false;
  if (thing) return c.block(who, thing.start, thing.end, null);
  return eachOf(c, everybodyNamed(c, who));
}

/** None of them is there for the rest of the day. */
function eachOf(c: Clause, all: Person[]): true {
  const said = c.why;
  // Lunch at Betty's is with Betty, also when nobody said so.
  for (const one of all)
    for (const t of c.day.things)
      if (
        t.state === "on" &&
        isAhead(c.day, t) &&
        t.where.toLowerCase() === `${one.name}'s`.toLowerCase() &&
        !inThing(t, one.key)
      )
        c.stuck(t);
  for (const one of all) {
    // Each of them hears it about themselves: "Kim bailed".
    if (all.length > 1)
      c.why = said
        .replace(new RegExp(`^${all.map((p) => literal(p.name)).join("(?:,| and) ")}`, "i"), one.name)
        .replace(/ are\b(?: both)?/, " is")
        .replace(/ have\b(?: both)?/, " has");
    c.block(one, c.now, MIDNIGHT, null);
  }
  c.why = said;
  return true;
}

/** "Kim and Theo bailed" */
const everybodyNamed = (c: Clause, first: Person) => [
  first,
  ...c.people.all.filter((p) => p !== first && p.role === "adult" && c.says(p)),
];

export function hurt(c: Clause): boolean {
  if (c.somebody().role === "you") c.guess("I took it that you stay at home today.");
  return ill(c);
}

export function ill(c: Clause): boolean {
  const taught = c.taught();
  if (taught && !c.fetched.includes(taught.key)) return c.stuck(taught);
  if (SITTER.test(c.low)) return noSitter(c);
  if (!c.named() && !isYours(c)) return false;
  const who = patient(c);
  // You can still take a call from your bed. Nobody asks that of somebody else who is ill.
  if (who.role === "you") return c.block(who, c.now, MIDNIGHT, HOME);
  if (who.role !== "child") return eachOf(c, everybodyNamed(c, who));
  const pickup = c.pickup(who),
    name = c.nameIn(who);
  const isTold =
    c.fetching(who) !== undefined ||
    FETCH_NOW.test(c.low) ||
    /\b(?:at|from) (?:school|nursery|daycare|kindergarten|preschool)\b/.test(c.low);
  if (!OFF_SCHOOL.test(c.low) && (isTold || (pickup && isAtSchool(c, who)))) {
    if (!isTold) c.guess(`I took it that ${name} is at school, so somebody has to fetch ${name} now.`);
    return fetch(c, who);
  }
  // "School called. Ava is ill": somebody is on the way already.
  const isFetched = c.shock.add.some(({ key }) => key === `care-${who.key}`);
  if (pickup && !isFetched) c.guess(`${upper(name)} stays home, so there is no pick-up.`);
  return careFor(c, who, c.now);
}

const SOMEBODY_OF_MINE =
  /^\W*(?:(?:and|but|so|because|cos|now) )*(?:my|our|the) (?!back|neck|knee|leg|foot|ankle|hip|shoulder|arm|wrist|hand|head|eyes?|stomach|tummy|throat|voice|skin|nose|chest|whole|fever|flu|temperature|migraine|cold|cough|doctor|gp|same|bad|sick)[\p{L}-]+ (?:\p{L}+ )?(?:has |is |'s |just )*(?:called|rang|phoned|texted|got|been|has|is|feels?|woke|off|ill|sick)\b/u;
/** "Feeling rough", "still got a fever", "my fever is back". But "Lena who covers the till is off sick" is about Lena. */
function isYours(c: Clause): boolean {
  if (c.subject) return IS_YOURS.test(c.subject);
  // "My assistant Lea called in sick": it is Lea who is ill. My back is me.
  if (SOMEBODY_OF_MINE.test(c.low)) return false;
  const before = c.low.slice(
    0,
    [ILL, HURT, OFF_SCHOOL]
      .map((sound) => sound.exec(c.low)?.index ?? Infinity)
      .reduce((a, b) => Math.min(a, b)),
  );
  return (
    /\b(?:i|i'm|i've|i'll|me|my|we|we've|we're|myself)\b/.test(before) ||
    (before.match(/[\p{L}']+/gu) ?? []).every((word) => LEFT_OUT_WORDS.has(word))
  );
}

/** Somebody who is off school is a child, also when we only hear of them now. */
function patient(c: Clause): Person {
  const who = c.somebody();
  return who.role === "adult" && SCHOOL.test(c.low) && !kindOf(who.name)
    ? (c.people.find(who.name, { child: true }) ?? who)
    : who;
}

/** Whoever was brought there is there. When nobody said, school has begun at 8:30. */
function isAtSchool(c: Clause, child: Person): boolean {
  const there = c.day.things.find(
    (t) => t.place === "school" && t.with.includes(child.key) && /\b(?:drop|take|bring|run)\b/i.test(t.title),
  );
  return there ? there.start <= c.day.minute : c.day.minute >= 8 * 60 + 30;
}

/** "Nina is sick and needs picking up at 11": they say when, so it is not as soon as you can. */
const WHEN_FETCHED =
  /\b(?:pick(?:ing|ed)? up|pick (?:\p{L}+ ){1,2}up|collect(?:ing|ed)?|fetch(?:ing|ed)?|get (?:him|her)|picking (?:\p{L}+ ){1,2}up) (?:\p{L}+ ){0,4}(?:at|by|around) \d[^,.;]*$/u;

/** School wants the child picked up now, and then somebody has to be at home with it. */
export function fetch(c: Clause, child: Person | null): boolean {
  if (!child) return false;
  if (c.shock.add.some((t) => t.with.includes(child.key))) return true;
  const { travel } = c.day,
    minute = c.now,
    pickup = c.pickup(child),
    told = c.fetching(child);
  // They know when, so nobody guesses. And whoever is home at eleven is not fetched again at three.
  if (told) return careFor(c, child, told.end + travel);
  const said = WHEN_FETCHED.test(c.low) ? c.times.at(-1) : undefined,
    hour = said && !said.end ? (pickup ? c.nearest(said, pickup) : c.settled(said, minute)) : undefined;
  const start =
      hour !== undefined && hour >= minute
        ? hour
        : Math.ceil((minute + Math.max(travel, RIDE_MINUTES)) / 15) * 15,
    end = start + 15;
  if (pickup) c.reschedule(pickup, start, end);
  else {
    const name = c.nameIn(child),
      school = child.name === name ? `${name}'s school` : "School";
    c.shock.add.push(
      newThing({
        key: `fetch-${child.key}`,
        title: `Pick up ${name}`,
        place: "school",
        where: school,
        start,
        end,
        with: [child.key],
        weight: 2,
        firm: ["time", "place", "today"],
      }),
    );
  }
  return careFor(c, child, end + travel);
}

/** "Emma needs collecting at 4 now" */
export function hasNewPickup(c: Clause): boolean {
  const child = c.child(),
    pickup = child && c.pickup(child);
  if (!pickup) return false;
  const start = c.nearest(c.times.at(-1)!, pickup);
  return c.reschedule(pickup, start, start + pickup.end - pickup.start);
}

export function careFor(c: Clause, child: Person, start: Minute, end = Math.max(EVENING, start + 60)): true {
  if (c.shock.add.some((t) => t.key === `care-${child.key}`)) return true;
  c.shock.add.push(lookAfter(c, child, start, end));
  return c.block(child, start, MIDNIGHT, HOME);
}

/**
 * Without the sitter somebody else has to be there, from when somebody would have been. That is while you are out tonight, or in
 * the hours the sitter had. By day a child at school is looked after until somebody fetches it, and a dog at the vet is with you.
 */
export function noSitter(c: Clause): true {
  const sitter = SITTER.exec(c.low)![0],
    who = c.people.find(`the ${sitter}`) ?? c.people.desk(`The ${sitter}`, "home"),
    isTheirs = (t: Thing) => t.doer === who.key || /sitter|nanny/i.test(t.title);
  const ahead = c.day.things.filter((t) => t.state === "on" && isAhead(c.day, t)),
    out = ahead
      .filter((t) => t.doer === "you" && t.where !== HOME && t.place !== "online" && !isTheirs(t))
      .sort((a, b) => b.end - b.start - (a.end - a.start));
  const tonight = out.find((t) => t.start >= 17 * 60),
    theirs = ahead.find((t) => t.doer === who.key);
  // Somebody is down for these hours, and now it is nobody. It is on the day already.
  if (theirs) return c.block(who, c.now, MIDNIGHT, null);
  c.block(who, c.now, MIDNIGHT, null);
  const child = childOf(c),
    fetched = child && c.pickup(child);
  // From school on somebody would have been at home with them, each time you are out again without them.
  const afternoons = fetched
    ? out.filter((t) => t !== tonight && t.start >= fetched.end && !t.with.includes(child.key))
    : [];
  const [byDay] = BY_DAY.test(sitter) && !fetched && !tonight ? out : [];
  const missing = [...new Set([tonight, byDay, ...afternoons].flatMap((t) => t ?? []))];
  const of = child ?? c.people.find("the kids")!;
  missing.forEach(({ start, end }, i) => {
    const care = lookAfter(c, of, start, end);
    c.shock.add.push(i ? { ...care, key: `${care.key}-${i + 1}` } : care);
  });
  return true;
}
/** Who a sitter is for. A cat that goes to the vet is no child. */
const childOf = (c: Clause): Person | null => {
  const isPet = ({ key }: Person) =>
    c.day.things.some((t) => t.with.includes(key) && /\b(?:vet|groomer|kennels?|cattery)\b/i.test(t.title));
  const child = c.child();
  return child && isPet(child) ? (c.people.all.find((p) => p.role === "child" && !isPet(p)) ?? null) : child;
};

/** "My brother's car broke down": what he was going to do needs somebody else, or he comes later. */
export function theirRide(c: Clause): boolean {
  const said = THEIR_RIDE.exec(c.low)!.groups!.who!,
    who = c.people.all.find((p) => p.role !== "you" && c.says(p)) ?? c.people.find(said);
  if (!who || who.role === "you") return false;
  const theirs = c.day.things.filter((t) => t.state === "on" && isAhead(c.day, t) && t.where !== HOME);
  const [drives] = theirs.filter((t) => t.doer === who.key);
  return drives
    ? c.block(who, c.now, Math.max(...theirs.filter((t) => t.doer === who.key).map((t) => t.end)), null)
    : lateGuest(c);
}

/** Somebody has to be at home with this child. */
const lookAfter = (c: Clause, child: Person, start: Minute, end: Minute): Thing =>
  newThing({
    key: `care-${child.key}`,
    title: `Look after ${c.nameIn(child)}`,
    place: "home",
    where: HOME,
    start,
    end,
    with: [child.key],
    weight: 2,
    firm: ["time", "place", "today"],
    light: true,
  });
export const newThing = (
  given: Pick<Thing, "key" | "title" | "place" | "where" | "start" | "end" | "with"> & Partial<Thing>,
): Thing => ({ doer: "you", weight: 1, firm: [], light: false, state: "on", stuck: null, ...given });
