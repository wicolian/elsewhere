// The small zod: this file is in every backend function, and the whole of zod is six times as big as the rest of it.
import * as z from "zod/mini";
import { changes } from "./changes.ts";
import { isCrowd } from "./crowd.ts";
import { holds, isPromised, latestStart } from "./due.ts";
import { handed } from "./favours.ts";
import { DOES, stepped } from "./friend/change.ts";
import { inYourHands } from "./friend/tells.ts";
import { aboutChild, canTake, goesOnWithoutYou, isFixed, isOnTheirSide, isByHand } from "./fixed.ts";
import { missing, withBorrowed } from "./gear.ts";
import { isRide, isThere } from "./journey.ts";
import { isDeskWork, kindOf } from "./kinds.ts";
import { earliestIn, latestIn } from "./now.ts";
import { newPartKey, originOf } from "./parts.ts";
import { runsIt } from "./read/window.ts";
import { canRebook, isNoneToday, nextOne } from "./rebook.ts";
import { forChild } from "./school-run.ts";
import { fitsBlock, inThing, isAhead } from "./problems.ts";
import { HOME, PLACE_KINDS } from "./types.ts";
import type { Day, Person, PlaceKind, Step, Thing } from "./types.ts";
import { needsDriving } from "./wishes/wished.ts";
import {
  agree,
  atThing,
  clock,
  doThing,
  byTitle,
  inside,
  isAction,
  isErrand,
  list,
  nameThing,
  noStop,
  personOf,
  upper,
  whoIn,
} from "./words.ts";

/** A sentence for whoever pulled the lever. Nothing changed. */
export class LeverError extends Error {
  override name = "LeverError";
}
const refuse = (sentence: string): never => {
  throw new LeverError(upper(sentence));
};

/** No part of a split is shorter than this. */
export const SHORTEST_PART = 15;
export const SHORTEST = 10;
const LATEST = 36 * 60;
const CAN_GO_ONLINE: ReadonlySet<PlaceKind> = new Set([
  "online",
  "work",
  "school",
  "clinic",
  "cafe",
  "stage",
  "worship",
]);
/** Somebody else decides how long you are in the chair. */
const TAKES_WHAT_IT_TAKES: ReadonlySet<PlaceKind> = new Set(["clinic", "salon", "garage"]);
const CAN_BE_AT_HOME: ReadonlySet<PlaceKind> = new Set(["food", "cafe", "party"]);

export const canHelp = (person: Person | undefined) => person?.role === "you" || person?.role === "adult";
/** Whoever does it cannot get there any more. Another time does not help: they need a taxi, or somebody who drives them. */
export const hasNoRide = (thing: Thing) => thing.ride === "lost" && thing.stuck !== null;
/** On a day in your own words the trouble is told in words, too: "You have no car to get there." */
const NO_WHEELS = /\b(?:car|van|truck|bike|bicycle|motorbike|scooter|get there|way there)\b/i;
const lacksWheels = (day: Day, thing: Thing) =>
  day.friend !== undefined &&
  thing.ride === undefined &&
  thing.stuck !== null &&
  thing.where !== HOME &&
  thing.place !== "online" &&
  !isRide(thing) &&
  NO_WHEELS.test(thing.stuck) &&
  // "Collect the car": a taxi there does not make it ready.
  !NO_WHEELS.test(thing.title);
/** Without a car, and still on the way there: slower than a taxi, or somebody who drives them. */
export const takesTheBus = (thing: Thing) =>
  thing.ride === "bus" && thing.whose === undefined && thing.place !== "online" && thing.where !== HOME;
/** It goes to somebody who has their own way there. */
export const theirOwnWay = (thing: Thing): Thing =>
  thing.ride === undefined || thing.ride === "bus"
    ? thing
    : { ...thing, ride: "lost", stuck: hasNoRide(thing) ? null : thing.stuck };
/** Somebody you know could drive you, unless they are the one who can't get there. */
export const canDrive = (thing: Thing, person: Person) =>
  person.role === "adult" &&
  person.side === "home" &&
  person.key !== thing.doer &&
  !isCrowd(person) &&
  person.helps !== false;

/** Closed today is closed all day. But a restaurant that said no to 7 may say yes to 8, and there are more flights. */
export const isOffToday = (thing: Thing) =>
  thing.stuck !== null &&
  !hasNoRide(thing) &&
  !canRebook(thing) &&
  ((isRide(thing) && isNoneToday(thing.stuck)) ||
    /\b(?:cancell?ed|called off|closed|shut|flooded|burn(?:ed|t) down|sold out|out of order)\b(?!.*\buntil\b)/i.test(
      thing.stuck,
    ));
/** You ship, restock and write on your own, and nobody is there to talk to online. */
const isAlone = byTitle(
  (title) =>
    /^(?:restock|stocktake|deploy|errands|laundry|packing)\b/i.test(title) ||
    (isAction(title) &&
      !/^(?:meet|see|teach|talk|speak|present|interview|coach|watch|visit|call|phone|ring|pay|book|go)\b/i.test(
        title,
      )),
);
/** The fish does not come over the internet, and nor does the band. */
const TALK =
  /\b(?:meeting|call|chat|talks?|review|sync|catch.?up|check.?in|kick.?off|planning|briefing|debrief|demo|presentation|pitch|training|workshop|webinar|class|lesson|lecture|seminar|tutorial|course|session|appointment|consultation|counsell?ing|coaching|council|committee|board|q&a|panel|viewing|quiz|club|group|with \S)/i;
const BROUGHT = /\b(?:orders?|delivery|deliveries|doors|soundcheck|gig)\b|^play$/i;
/** Nobody cuts hair over a screen. */
const ON_YOU =
  /\b(?:grooms?|brides?|best man|hair\w*|haircuts?|barber|nails?|manicure|massage|facial|tattoo|waxing|fittings?|trim|colour|dye|(?:hairdresser|chef|cook|baker|florist|nurse|carer|mechanic|plumber|electrician|gardener|cleaner|driver|waiter|waitress|builder|photographer|vet|midwife) work)\b/i;
/** What went wrong took the screen with it. */
const NO_SCREEN =
  /\b(?:laptop|computer|internet|wi-?fi|broadband|router|no power|power(?:['’]s| is| has)? (?:gone|out|cut)|power cut|blackout|docker|database|db|servers?)\b/i;
/** The place and the name both count: a "dentist" at a place we know nothing about still needs your teeth there. */
export const canGoOnline = (day: Day, thing: Thing) =>
  !isFixed(day, thing, "place") &&
  !thing.light &&
  !isErrand(thing.title) &&
  !isDeskWork(thing.title) &&
  !isByHand(thing) &&
  !isAlone(thing.title) &&
  !BROUGHT.test(thing.title) &&
  !ON_YOU.test(thing.title) &&
  // Of a thing we know nothing about, only talk goes over a screen: no boiler, no cows, and no dog that needs a haircut.
  (kindOf(thing.title) !== null || thing.place === "online" || TALK.test(thing.title)) &&
  !(thing.stuck !== null && NO_SCREEN.test(thing.stuck)) &&
  !runsIt(thing) &&
  CAN_GO_ONLINE.has(thing.place) &&
  CAN_GO_ONLINE.has(kindOf(thing.title)?.place ?? thing.place);
/** Nobody has the whole team over for lunch because the plumber is late. */
const WITH_A_CROWD =
  /\b(?:team|staff|office|company|client|customer|rehearsal|wedding|charity|class|leaving|networking|whole family|\d0th|reception|ceremony|speech|toast|wake|langar|banquet|buffet)\b/i;
export const canBeAtHome = (day: Day, thing: Thing) =>
  !isFixed(day, thing, "place") &&
  !awayAt(day, thing) &&
  !isByHand(thing) &&
  (isDeskWork(thing.title) ||
    ((CAN_BE_AT_HOME.has(thing.place) || (kindOf(thing.title)?.place === "food" && !thing.with.length)) &&
      !WITH_A_CROWD.test(thing.title) &&
      !(kindOf(thing.title)?.job ?? false)));
/** Nobody fetches half a child. */
export const canSplit = (day: Day, thing: Thing) => forChild(day, thing) !== "run";
export const canShorten = (day: Day, thing: Thing) =>
  !isFixed(day, thing, "time") &&
  // "Still needs icing (3 hours)": in one hour it is not iced.
  !(thing.whole && thing.due) &&
  !TAKES_WHAT_IT_TAKES.has(thing.place) &&
  !/^sleep\b/i.test(thing.title) &&
  // Two dozen cupcakes take as long as they take.
  !/^(?:bake|ice|decorate|make (?:\d+|a dozen|(?:the|a) \S*cake))\b/i.test(thing.title) &&
  !isWaitedFor(day, thing);
/** The plumber comes when they come, in the hours they gave. Whoever is home for them stays for all of it. */
const isWaitedFor = (day: Day, thing: Thing) => {
  const kind = kindOf(thing.title);
  return (
    thing.where === HOME &&
    thing.light &&
    !aboutChild(day, thing) &&
    ((kind?.place === "home" && kind.light === true) ||
      thing.with.some((who) => personOf(day, who)?.role === "desk"))
  );
};

/** Flights and trains of whoever does this thing. After one they are in another city, after two they are back. */
const trips = (day: Day, thing: Thing) =>
  day.things.filter((t) => t.state === "on" && t !== thing && isRide(t) && inThing(t, thing.doer ?? "you"));
/** The trip that has already taken them away from home when this thing starts. */
const awayAt = (day: Day, thing: Thing): Thing | undefined => {
  const before = trips(day, thing).filter((t) => t.start <= thing.start);
  return before.length % 2 ? before[before.length - 1] : undefined;
};
/** The trip between the time of a thing and a new time, when that puts it in the wrong city. A thing that is impossible where it stands has no side. */
export function otherSide(day: Day, thing: Thing, start: number): Thing | undefined {
  if (comesFirst(day, thing, thing.start)) return undefined;
  if (
    thing.place === "online" ||
    day.blocks.some(
      (b) => b.who === thing.doer && !fitsBlock(thing, b) && b.from < thing.end && b.until > thing.start,
    )
  )
    return undefined;
  const crossed = trips(day, thing).filter(
    (t) => t.start > Math.min(thing.start, start) && t.start <= Math.max(thing.start, start),
  );
  return crossed.length % 2 ? crossed[0] : undefined;
}

/** The cake is iced before it is on its way. */
const MADE = /^(?:ice|bake|finish|make|decorate|wrap|print|photocopy|sign|cook|sew|repair|write)\b/i,
  BRINGS = /^(?:deliver|take|drop|bring|post|send|submit|hand|return)\b/i;
const goods = ({ title }: Thing) =>
  title
    .toLowerCase()
    .split(/\s+/)
    .slice(1)
    .filter((word) => word.length > 3);
const isSameGoods = (one: Thing, two: Thing) => goods(one).some((word) => goods(two).includes(word));
/** What has to be ready before this can go. */
export const readyBefore = (day: Day, thing: Thing, start: number): Thing | undefined =>
  BRINGS.test(thing.title)
    ? day.things.find(
        (t) =>
          MADE.test(t.title) &&
          t !== thing &&
          t.state === "on" &&
          isSameGoods(t, thing) &&
          t.end <= thing.start &&
          t.end > start,
      )
    : undefined;

const PACKING = /\b(?:pack(?:ing)?|check.?in)\b/i,
  TRIP = /\b(?:flight|fly|plane|train|ferry|coach)\b/i;
const REVISING = /\b(?:revis\w+|study\w*|practi[sc]e for)\b/i,
  EXAM = /\b(?:exam|finals|test)\b/i;
const CHECK_IN = /\bcheck.?in\b/i,
  HOTEL = /\b(?:hotel|hostel|motel|guest ?house|airbnb|b&b|inn|lodge|resort|apartment)\b/i;
const TO_BOARD =
  /\b(?:online|mobile|flight|plane|airport|airline|bags?|desk|counter|gate|terminal|train|station|ferry|coach)\b/i;
/** You check in for the flight before it leaves, and at the hotel after it lands. A bare "check-in" is for the flight until you are there. */
const isAtHotel = (thing: Thing, trip: Thing) =>
  CHECK_IN.test(thing.title) &&
  (HOTEL.test(thing.title) ||
    (!TO_BOARD.test(thing.title) &&
      thing.place === "hotel" &&
      (/\bcheck.?in (?:at|to)\b/i.test(thing.title) || thing.start >= trip.end)));
/** What this has to come before, when a new time puts it after: nobody packs when the plane is gone. */
export function comesFirst(day: Day, thing: Thing, start = Infinity): Thing | undefined {
  const brought = MADE.test(thing.title)
    ? day.things.find((t) => BRINGS.test(t.title) && t !== thing && t.state === "on" && isSameGoods(thing, t))
    : undefined;
  if (brought && start >= brought.start && thing.start < brought.start) return brought;
  const next = PACKING.test(thing.title) ? TRIP : REVISING.test(thing.title) ? EXAM : null;
  if (!next) return undefined;
  const all = day.things.filter(
    (t) => t.key !== thing.key && t.state === "on" && next.test(t.title) && !isAtHotel(thing, t),
  );
  // With one trip in the day, packing is for that trip, also when the trip just moved to an earlier time.
  return all.find((t) => start >= t.start && (thing.start < t.start || (next === TRIP && all.length === 1)));
}

const aThing = z.string().check(z.describe("The key of the thing."));
const aNumber = (least: number, most: number, what: string) =>
  z.int().check(z.gte(least), z.lte(most), z.describe(what));
const aMinute = (what: string) =>
  aNumber(0, LATEST, `${what} In minutes after midnight: 9:00 is 540, 15:30 is 930.`);
const aPerson = (what: string) => z.string().check(z.describe(`The key of the person who ${what}.`));

export type Lever<A extends z.ZodMiniObject = z.ZodMiniObject> = {
  name: string;
  title: string;
  /** One sentence for a model. */
  says: string;
  args: A;
  /** The day after it, or a LeverError. `pull` checks the arguments first. */
  act(day: Day, args: z.infer<A>): Day;
};
const lever = <A extends z.ZodMiniObject>(given: Lever<A>): Lever<A> => given;

const find = (day: Day, key: string): Thing =>
  day.things.find((t) => t.key === key) ??
  refuse(`There is no thing called "${key}". Use one of these: ${day.things.map((t) => t.key).join(", ")}.`);

/** The thing, if there is still something to change about it. */
function open(day: Day, key: string): Thing {
  const thing = find(day, key);
  if (!isAhead(day, thing)) refuse(`${nameThing(thing)} ${agree(thing, "is")} already over.`);
  if (thing.state !== "on")
    refuse(`${nameThing(thing)} ${agree(thing, "is")} not on today. Put it back first.`);
  return thing;
}
const replace = (day: Day, old: Thing, ...now: Thing[]): Day => ({
  ...day,
  things: day.things.flatMap((t) => (t === old ? now : [t])),
});

/** Somebody who can be in charge of anything at all. */
function grownUp(day: Day, thing: Thing, to: string): Person {
  const person =
    personOf(day, to) ??
    refuse(`There is nobody called "${to}". Use one of these: ${day.people.map((p) => p.key).join(", ")}.`);
  if (person.role === "child")
    refuse(`${inside(person.name)} is a child and can't be in charge of ${nameThing(thing)}. Ask an adult.`);
  if (person.role === "desk")
    refuse(
      `${inside(person.name)} is a business and can't take over ${nameThing(thing)}. Ask somebody you know.`,
    );
  return person;
}
/** Somebody who can do it instead of whoever has it now. */
function helper(day: Day, thing: Thing, to: string): string {
  const person = grownUp(day, thing, to);
  if (isCrowd(person))
    refuse(`${inside(person.name)} can't take over ${nameThing(thing)}. Ask one person you know.`);
  if (person.helps === false)
    refuse(`${inside(person.name)} can't be asked for that today. Ask somebody else, or move it.`);
  if (isFixed(day, thing, "who"))
    refuse(
      `Nobody can ${doThing(thing) ?? `be ${atThing(day, thing, thing.doer ?? "you")}`} for ${whoIn(day, thing.doer)}. Move it, or leave it for another day.`,
    );
  if (thing.doer === to)
    refuse(`${whoIn(day, to)} already ${to === "you" ? "have" : "has"} ${nameThing(thing)}.`);
  if (thing.can?.includes(to) && canTake(day, thing, to)) return to;
  if (thing.cannot?.includes(to))
    refuse(
      `That is nothing ${inside(person.name)} could do for ${whoIn(day, thing.doer)}. Ask somebody else.`,
    );
  if (person.role === "adult" && !isOnTheirSide(day, thing, person))
    refuse(
      person.side === "work"
        ? `${inside(person.name)} is somebody from work and can't ${doThing(thing) ?? `do ${nameThing(thing)}`} for ${whoIn(day, thing.doer)}. Ask family or a friend.`
        : `${nameThing(thing)} ${agree(thing, "is")} part of a job, so ${inside(person.name)} can't do it for ${whoIn(day, thing.doer)}. Ask somebody from work, or move it.`,
    );
  if (person.role === "adult" && !isThere(day, thing, to))
    refuse(
      `${inside(person.name)} is in another town and can't ${doThing(thing) ?? `be ${atThing(day, thing, to)}`}. Do it online, leave it for another day, or ask somebody who is there.`,
    );
  if (person.met && aboutChild(day, thing))
    refuse(
      `${inside(person.name)} is only somebody ${whoIn(day, thing.doer)} ${thing.doer === "you" ? "meet" : "meets"} today, and nobody hands them a child. Ask family, or somebody who helps.`,
    );
  if (!canTake(day, thing, to))
    refuse(
      `${nameThing(thing)} is about ${inside(person.name)}, so ${inside(person.name)} can't do it for ${whoIn(day, thing.doer)}. Ask somebody else.`,
    );
  return to;
}
/** "The report has to be done by 4 pm" */
const sayDue = (thing: Thing) =>
  `${nameThing(thing)} ${agree(thing, "has")} to be ${thing.due!.begins ? "" : "done "}by ${clock(thing.due!.by)}`;
/** Somebody is waiting for it, so it cannot simply go away. */
function letGo(day: Day, key: string): Thing {
  const thing = open(day, key);
  if (holds(day, thing) && !thing.due!.shuts)
    refuse(`${sayDue(thing)}. Do it before that, or hand it to somebody.`);
  // On a day in their own words only the one that it is all about is held against them: "Skip the class" is up to them.
  if (isFixed(day, thing, "today") && !(day.friend && thing.weight < 3))
    refuse(
      `${doThing(thing) ? `Somebody has to ${doThing(thing)}` : `${nameThing(thing)} ${agree(thing, "has")} to happen`} today. Hand it to somebody instead.`,
    );
  return thing;
}

const move = lever({
  name: "move",
  title: "Move",
  says: "Give a thing a new start time today. It stays as long as it was. Everybody in it gets asked.",
  args: z.strictObject({ thing: aThing, start: aMinute("The new start.") }),
  act(day, { thing: key, start }) {
    const thing = open(day, key);
    if (hasNoRide(thing))
      refuse(
        `${noStop(thing.stuck!)}, and that is the same at any other time. Take a taxi, or ask somebody for a lift.`,
      );
    // Nobody can move a flight. But when it is cancelled you can look for a later one.
    const rebook = canRebook(thing);
    if (isOffToday(thing))
      refuse(
        `${noStop(thing.stuck!)}, so another time today does not help. Leave it for another day, or do it somewhere else.`,
      );
    if (isFixed(day, thing, "time") && !rebook)
      refuse(`The time of ${nameThing(thing)} is fixed. Hand it over, or leave it for another day.`);
    if (rebook && start < nextOne(thing).least)
      refuse(
        `${nameThing(thing)} can only be swapped for a later one. Pick ${clock(nextOne(thing).least)} or later, and look for one that really leaves then.`,
      );
    if (start === thing.start)
      refuse(`${nameThing(thing)} ${agree(thing, "is")} already at ${clock(start)}.`);
    if (start < day.minute)
      refuse(
        `${nameThing(thing)} can't move to ${clock(start)}, because it is already ${clock(day.minute)}. Pick a later time.`,
      );
    if (start < earliestIn(day))
      refuse(`${clock(start)} is the middle of the night. Pick ${clock(earliestIn(day))} or later.`);
    if (start > latestIn(day))
      refuse(`${clock(start)} is too late to start. Pick ${clock(latestIn(day))} or earlier.`);
    if (start > latestStart(day, thing))
      refuse(`${sayDue(thing)}. Pick ${clock(latestStart(day, thing))} or earlier.`);
    const trip = otherSide(day, thing, start);
    if (trip)
      refuse(
        `${clock(start)} is on the other side of ${nameThing(trip)}, and ${nameThing(thing)} ${agree(thing, "is")} not there. Pick a time ${start < thing.start ? "after" : "before"} it.`,
      );
    const next = comesFirst(day, thing, start);
    if (next)
      refuse(
        `${nameThing(thing)} ${agree(thing, "comes")} before ${nameThing(next)}. Pick a time before ${clock(next.start)}.`,
      );
    const first = readyBefore(day, thing, start);
    if (first)
      refuse(
        `${nameThing(first)} ${agree(first, "comes")} before ${nameThing(thing)}. Pick ${clock(first.end)} or later.`,
      );
    // From now on this is what they heard.
    const { ours: _, ...rest } = thing;
    return replace(day, thing, { ...rest, start, end: start + thing.end - thing.start, stuck: null });
  },
});

const shorten = lever({
  name: "shorten",
  title: "Shorten",
  says: "Make a thing shorter. It starts when it did and ends sooner.",
  args: z.strictObject({
    thing: aThing,
    minutes: aNumber(SHORTEST, LATEST, "How long it takes now, in minutes."),
  }),
  act(day, { thing: key, minutes }) {
    const thing = open(day, key);
    if (isFixed(day, thing, "time"))
      refuse(`The time of ${nameThing(thing)} is fixed. You can't leave early.`);
    if (!canShorten(day, thing))
      refuse(
        `${nameThing(thing)} ${agree(thing, "takes")} the time that is planned. Move it, or leave it for another day.`,
      );
    if (minutes >= thing.end - thing.start)
      refuse(`${nameThing(thing)} takes ${thing.end - thing.start} minutes. Pick something shorter.`);
    if (thing.start + minutes <= day.minute)
      refuse(`It is already ${clock(day.minute)}. ${upper(nameThing(thing))} can't have ended before now.`);
    return replace(day, thing, { ...thing, end: thing.start + minutes });
  },
});

const hand = lever({
  name: "hand",
  title: "Hand over",
  says: "Give a thing to another adult, who does it instead. They get asked.",
  args: z.strictObject({ thing: aThing, to: aPerson("does it now") }),
  act(day, { thing: key, to }) {
    const thing = open(day, key);
    const doer = helper(day, thing, to);
    return replace(day, thing, handed(theirOwnWay(thing), doer));
  },
});

const split = lever({
  name: "split",
  title: "Split",
  says: "Cut a long thing in two at a time you choose. Whoever has it keeps the first part, another adult takes the second.",
  args: z.strictObject({
    thing: aThing,
    at: aMinute("When the other person takes over."),
    to: aPerson("takes the second part"),
  }),
  act(day, { thing: key, at, to }) {
    const thing = open(day, key);
    if (!canSplit(day, thing))
      refuse(
        `One person has to ${doThing(thing) ?? `do ${nameThing(thing)}`} from start to end. Hand it over instead.`,
      );
    const doer = helper(day, thing, to);
    if (at < day.minute)
      refuse(`It is already ${clock(day.minute)}. Pick a later time to split ${nameThing(thing)}.`);
    if (at < thing.start + SHORTEST_PART || at > thing.end - SHORTEST_PART)
      refuse(
        `Split ${nameThing(thing)} between ${clock(thing.start + SHORTEST_PART)} and ${clock(thing.end - SHORTEST_PART)}, so both parts are worth it.`,
      );
    return replace(
      day,
      thing,
      { ...thing, end: at },
      { ...handed(theirOwnWay(thing), doer), key: newPartKey(day, thing.key), start: at },
    );
  },
});

const drop = lever({
  name: "drop",
  title: "Drop",
  says: "Take a thing off today for good. The people in it get told.",
  args: z.strictObject({ thing: aThing }),
  act: (day, { thing: key }) => {
    const thing = letGo(day, key);
    if (isPromised(day, thing))
      refuse(
        `${sayDue(thing)}, and ${whoIn(day, thing.due!.to)} is waiting for it. Leave it for another day, and they get asked.`,
      );
    return replace(day, thing, { ...thing, state: "off" });
  },
});

const later = lever({
  name: "later",
  title: "Another day",
  says: "Leave a thing for another day. The people in it get asked for a new day. You don't pick one, because you can't know if they are free.",
  args: z.strictObject({ thing: aThing }),
  act: (day, { thing: key }) => {
    const thing = letGo(day, key),
      next = comesFirst(day, thing);
    if (goesOnWithoutYou(thing))
      refuse(
        `${nameThing(thing)} ${agree(thing, "goes")} on without you, so there is no other day for it. Drop it if you have to miss it, or keep it and change something else.`,
      );
    if (next)
      refuse(
        `${nameThing(next)} ${agree(next, "is")} today, so there is no point in ${nameThing(thing)} another day. Drop it, or pick a time before ${clock(next.start)}.`,
      );
    return replace(day, thing, { ...thing, state: "later" });
  },
});

const goOnline = lever({
  name: "goOnline",
  title: "Do it online",
  says: "Do a meeting, a class or a talk as a video call, from anywhere, also while something keeps you at home.",
  args: z.strictObject({ thing: aThing }),
  act(day, { thing: key }) {
    const thing = open(day, key);
    if (thing.place === "online") refuse(`${nameThing(thing)} ${agree(thing, "is")} online already.`);
    if (!canGoOnline(day, thing))
      refuse(`${nameThing(thing)} can't happen on a screen. Somebody has to be there.`);
    return replace(day, thing, { ...thing, place: "online", where: "Online", stuck: null });
  },
});

const atHome = lever({
  name: "atHome",
  title: "Have it at home",
  says: "Have a meal, a coffee or a party at your home instead of going out, or do there what you do alone at a desk.",
  args: z.strictObject({ thing: aThing }),
  act(day, { thing: key }) {
    const thing = open(day, key);
    if (thing.where === HOME) refuse(`${nameThing(thing)} ${agree(thing, "is")} at home already.`);
    const trip = awayAt(day, thing);
    if (trip)
      refuse(
        `${whoIn(day, thing.doer)} can't be home at ${clock(thing.start)}, because of ${nameThing(trip)}. Move it, or leave it for another day.`,
      );
    if (!canBeAtHome(day, thing))
      refuse(
        `${nameThing(thing)} can't happen at home. Only a meal, a coffee, a party or work at a desk can.`,
      );
    // The restaurant is not coming along.
    const guests = thing.with.filter((p) => personOf(day, p)?.role !== "desk");
    return replace(day, thing, { ...thing, place: "home", where: HOME, with: guests, stuck: null });
  },
});

const ride = lever({
  name: "ride",
  title: "Get a lift",
  says: "When somebody has lost their way to a thing (no car, no bus, they can't drive), they take a taxi there, or somebody from home drives them. Whoever drives gets asked. The thing itself stays as it is.",
  args: z.strictObject({
    thing: aThing,
    to: z.string().check(z.describe('"taxi", or the key of the adult who drives them there.')),
  }),
  act(day, { thing: key, to }) {
    const thing = open(day, key);
    const isAsked = day.wishes?.some(({ kind }) => kind === "drive") && needsDriving(day, thing);
    const isTheirs = thing.ride === "bus" && !takesTheBus(thing);
    // Whoever told their day in their own words may take a taxi to whatever they like.
    const isOwn = day.friend !== undefined && thing.ride === undefined;
    if (isOwn && (thing.where === HOME || thing.place === "online"))
      refuse(
        `${nameThing(thing)} ${agree(thing, "is")} ${thing.where === HOME ? "at home" : "online"}, so nobody has to go there.`,
      );
    if (
      !isOwn &&
      !isAsked &&
      (thing.ride === undefined || (thing.ride === "lost" && thing.stuck === null) || isTheirs)
    )
      refuse(`${whoIn(day, thing.doer)} can still get to ${nameThing(thing)}.`);
    if (to === thing.ride) refuse(`${nameThing(thing)} ${agree(thing, "has")} that already.`);
    if (to !== "taxi" && !canDrive(thing, grownUp(day, thing, to)))
      refuse(
        `${upper(whoIn(day, to))} can't drive ${whoIn(day, thing.doer)}. Take a taxi, or ask family or a friend.`,
      );
    return replace(day, thing, { ...thing, ride: to, stuck: null });
  },
});

const NOBODY_IS_UP = 5 * 60,
  // What a model writes when it has lost its way.
  NOTHING_TO_DO = /^(?:please|sorry|none?|n\/a|test|new thing)\b|\bavailable (?:actions|tools|options)\b/i;
const add = lever({
  name: "add",
  title: "Add",
  says: "Put a new thing in the day, like a taxi to book or a call to make.",
  args: z.strictObject({
    title: z
      .string()
      .check(
        z.trim(),
        z.minLength(1),
        z.maxLength(60),
        z.describe("A few plain words, like Call the school."),
      ),
    place: z.enum(PLACE_KINDS).check(z.describe("What kind of place it is.")),
    where: z.optional(
      z
        .string()
        .check(
          z.trim(),
          z.maxLength(60),
          z.describe("The name of the place, like Leo's school. Leave it out for home and online."),
        ),
    ),
    start: aMinute("When it starts."),
    minutes: aNumber(SHORTEST, 24 * 60, "How long it takes."),
    doer: z.optional(aPerson("does it")),
    with: z.optional(
      z.array(z.string()).check(z.maxLength(8), z.describe("The keys of the other people in it.")),
    ),
  }),
  act(day, { title, place, where, start, minutes, doer = "you", with: others = [] }) {
    if (start < day.minute) refuse(`It is already ${clock(day.minute)}. Pick a later time.`);
    if (start < NOBODY_IS_UP && start > day.minute + 3 * 60)
      refuse(`${clock(start)} is the middle of the night. Pick ${clock(NOBODY_IS_UP)} or later.`);
    if (day.things.some((one) => one.state === "on" && one.title.toLowerCase() === title.toLowerCase()))
      refuse(`"${title}" is on the day already. Change that one instead.`);
    if (NOTHING_TO_DO.test(title)) refuse(`"${title}" is nothing that anybody does.`);
    for (const who of others)
      if (!personOf(day, who))
        refuse(
          `There is nobody called "${who}". Use one of these: ${day.people.map((p) => p.key).join(", ")}.`,
        );
    const base =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "thing";
    let key = base;
    for (let n = 2; day.things.some((t) => originOf(t.key) === key); n++) key = `${base}-${n}`;
    const thing: Thing = {
      key,
      title: upper(title),
      place,
      where: place === "home" ? HOME : place === "online" ? "Online" : where || upper(place),
      start,
      end: start + minutes,
      doer: null,
      with: others.filter((p) => p !== doer),
      weight: 1,
      firm: [],
      light: false,
      state: "on",
      stuck: null,
    };
    return { ...day, things: [...day.things, { ...thing, doer: grownUp(day, thing, doer).key }] };
  },
});

const restore = lever({
  name: "restore",
  title: "Put it back",
  says: "Put a dropped or postponed thing back on today, at the time it had.",
  args: z.strictObject({ thing: aThing }),
  act(day, { thing: key }) {
    const thing = find(day, key);
    if (thing.state === "on") refuse(`${nameThing(thing)} ${agree(thing, "is")} on today already.`);
    if (thing.start < day.minute)
      refuse(`${nameThing(thing)} was at ${clock(thing.start)}, and it is already ${clock(day.minute)}.`);
    // It comes back without the trouble it had: there is still no car, and there are taxis.
    const byTaxi = lacksWheels(day, thing) ? { ride: "taxi", stuck: null } : {};
    return replace(day, thing, { ...thing, state: "on", ...byTaxi });
  },
});

export const ACTS = { move, shorten, hand, split, drop, later, goOnline, atHome, ride, add, restore };
export type LeverName = keyof typeof ACTS;
export const LEVERS = Object.values(ACTS) as unknown as readonly Lever[];

/** They only meet this person today, and say that they can help all the same. */
export const trusting = (day: Day, who: string): Day => ({
  ...day,
  people: day.people.map((one) => (one.key === who && one.met ? { ...one, met: false } : one)),
});
/** "Tilda can do it", about a child, and Tilda is only met today. Whose child it is says so, so this is on no list a model reads. */
const trust = lever({
  name: "trust",
  title: "They can do it",
  says: "Somebody you only meet today is a helper today, and does this.",
  args: hand.args,
  act: (day, { thing, to }) => hand.act(trusting(day, to), { thing, to }),
});
/** Only a word from you is missing for this person to do this thing. */
export function needsTrust(day: Day, thing: string, to: string): boolean {
  if (!personOf(day, to)?.met) return false;
  const can = ({ act }: typeof hand) => {
    try {
      return !!act(day, { thing, to });
    } catch (error) {
      if (error instanceof LeverError) return false;
      throw error;
    }
  };
  return !can(hand) && can(trust);
}

/** Only for what broke, and most things are not broken. So this is on no list a model reads either: the rules know when it helps. */
const borrow = lever({
  name: "borrow",
  title: "Borrow one",
  says: "Somebody lends you what broke, and the thing goes on as planned.",
  args: z.strictObject({ thing: aThing }),
  act(day, { thing: key }) {
    const thing = open(day, key);
    if (!missing(thing)) refuse(`Nothing that ${nameThing(thing)} needs can be borrowed.`);
    return withBorrowed(day, thing);
  },
});

const text = (most: number) => z.optional(z.string().check(z.trim(), z.maxLength(most)));
const minute = () => z.optional(z.int().check(z.gte(0), z.lte(LATEST)));
/** One step of whoever read the whole day and thought about it, see `friend/`. The planners of such a day know no other. */
const change = lever({
  name: "change",
  title: "Change",
  says: "One step of a plan, said in one sentence.",
  args: z.strictObject({
    do: z.enum(DOES),
    says: z.string().check(z.maxLength(200)),
    thing: text(80),
    title: text(80),
    who: text(80),
    with: text(500),
    place: text(60),
    start: minute(),
    end: minute(),
    way: z.optional(
      z.strictObject({
        says: z.string(),
        open: z.nullable(z.string()),
        fine: z.optional(z.array(z.string())),
      }),
    ),
    tells: z.optional(
      z.array(
        z.strictObject({
          ...{ to: z.nullable(z.string()), name: z.string(), asks: z.boolean() },
          text: z.string().check(z.maxLength(500)),
        }),
      ),
    ),
  }),
  act(day, step) {
    const after = stepped(day, step as Step);
    return typeof after === "string" ? refuse(after) : after;
  },
});

/** What a model reads when it got the arguments wrong. */
function fixFor({ name, args }: Lever, issue: z.core.$ZodIssue): string {
  if (issue.code === "unrecognized_keys")
    return `"${name}" takes ${list(Object.keys(args.shape))}, and not ${list(issue.keys)}.`;
  const field = String(issue.path[0] ?? ""),
    schema = args.shape[field];
  if (!schema) return `"${name}" takes ${list(Object.keys(args.shape))}.`;
  const range =
    issue.code === "too_small"
      ? ` At least ${issue.minimum}.`
      : issue.code === "too_big"
        ? ` At most ${issue.maximum}.`
        : "";
  const inner = schema instanceof z.ZodMiniOptional ? schema.def.innerType : schema;
  return `"${field}" is not right. ${z.globalRegistry.get(inner)?.description ?? ""}${range}`;
}

/** Change the day in one way. Says what changed, or throws a LeverError that says why not and what to try. */
export function pull(day: Day, name: string, args: unknown): { day: Day; says: string } {
  const found =
    [...LEVERS, ...[trust, borrow, change].map((one) => one as unknown as Lever)].find(
      (l) => l.name === name,
    ) ??
    refuse(`There is no lever called "${name}". Use one of these: ${LEVERS.map((l) => l.name).join(", ")}.`);
  const given = found.args.safeParse(args);
  if (!given.success) return refuse(given.error.issues.map((issue) => fixFor(found, issue)).join(" "));
  const did = found.act(day, given.data),
    after = name === change.name ? did : inYourHands(day, did);
  return {
    day: after,
    says: changes(day, after)
      .map((c) => c.says)
      .join(" "),
  };
}
