// What bad news does to a day. Here a sentence finds out which kind of news it is. What each kind does is in
// `wrong-people.ts` and `wrong-things.ts`, and `clause.ts` knows who and what the sentence means.
import type { Day, Shock } from "../types.ts";
import { FULL } from "./by-its-hour.ts";
import { Clause } from "./clause.ts";
import type { News } from "./clause.ts";
import type { People } from "./people.ts";
import {
  CALLED_IN,
  CAN_THEN,
  CANT,
  CHILD_OUT,
  FETCH_NOW,
  HALF_DAY,
  HAS_TO_BE,
  HELD,
  HURT,
  ILL,
  IN_REPAIR,
  IS_OVER,
  isStranded,
  LASTS,
  LATE,
  LATE_BY_RIDE,
  MISSED,
  MOVED,
  NEVER_CAME,
  NO_SERVICE,
  NEEDS_A_LIFT,
  NEEDS_ME,
  NO_SCHOOL,
  NOT_FREE,
  NOT_OUT_BEFORE,
  NOT_READY,
  NOT_STARTED,
  NOT_THERE,
  OFF_SCHOOL,
  ONLY_LEFT,
  ONLY_WHEN,
  NO_KEYS,
  ON_THE_ROAD,
  ON_THE_WAY,
  OVER,
  OVERSLEPT,
  READY_AT,
  READY_THEN,
  RIDE,
  RIDE_TROUBLE,
  SCHOOL,
  SEES_US,
  SENT_HOME,
  SOONER_LATER,
  STAY_IN,
  START_NOW,
  STAY_ON,
  STOPPED,
  THEIR_RIDE,
  THERE_AT,
  NOT_THEN,
  THEN_NOW,
  WAITING_FOR,
  WANTS_ME,
  WEATHER,
} from "./sounds.ts";
import { arrivesAfter, awayIn, isArrival, notThere, shutAsAlways } from "./wrong-places.ts";
import {
  away,
  fetch,
  hasNewPickup,
  careFor,
  held,
  hurt,
  ill,
  late,
  lateGuest,
  noSitter,
  overslept,
  SITTER,
  theirRide,
} from "./wrong-people.ts";
import { onlyThen } from "./wrong-hours.ts";
import {
  calledIn,
  atAnotherHour,
  hasNewTime,
  isOff,
  lasts,
  missed,
  needsALift,
  needsMe,
  notOutBefore,
  onlyLeft,
  neverCame,
  newTime,
  notThen,
  noService,
  notInYet,
  notReady,
  notStarted,
  nowhereUntil,
  readyAt,
  readyThen,
  runsOver,
  seesUs,
  shift,
  slower,
  lateByRide,
  stayIn,
  stayOn,
  waitsFor,
  wantsMe,
} from "./wrong-things.ts";
import { isMoreOnTheCar, isWhyNoDriving, once } from "./same-news.ts";

export type Trouble = {
  shock: Shock;
  /** What each of the clauses does by itself. Null for what nobody understood. */ each: (Shock | null)[];
  /** Which of them make every way longer, and do not say how long it takes. */ guessedWay: boolean[];
  /** Said, and not understood. */ missed: number[];
  /** Said, understood, and still a bit of a guess. */ guessed: { clause: number; says: string }[];
};

/** How much bad news does, except keep somebody away. */
const othersIn = ({ add, move, stuck, travel }: Shock) =>
  add.length + move.length + stuck.length + (travel ?? 0);

/** Turn "the 11 got moved to 3" into what it does to a day. In `day.people` are only those who have a part in it. */
export function wrongWith(day: Day, clauses: readonly News[], people: People): Trouble {
  const shock: Shock = { says: "", blocks: [], add: [], move: [], stuck: [], travel: null };
  const missed: number[] = [],
    guessed: Trouble["guessed"] = [],
    heard: string[] = [],
    each: Trouble["each"] = [],
    guessedWay: boolean[] = [];
  for (const [i, news] of clauses.entries()) {
    const clause = new Clause(day, shock, people, news, (says) => guessed.push({ clause: i, says }));
    const was = { ...shock, add: [...shock.add], move: [...shock.move], stuck: [...shock.stuck] },
      had = shock.blocks.length,
      others = othersIn(shock);
    const isOnlyWhy = isWhyNoDriving(
      news.said,
      clauses.map(({ said }) => said),
    );
    let isHeard =
      isOnlyWhy ||
      isUnderstood(clause) ||
      isMoreOnTheCar(
        news.said,
        clauses.map(({ said }) => said),
      );
    const strangers = shock.blocks.slice(had).filter((b) => !day.people.some((p) => p.key === b.who));
    // Nobody in this day needs Marco, so when he can't come only they know what that changes.
    if (isHeard && strangers.length && othersIn(shock) === others) {
      shock.blocks = shock.blocks.filter((b) => !strangers.includes(b));
      isHeard = shock.blocks.length > had;
    }
    if (isHeard) heard.push(clause.why);
    else missed.push(i);
    const does = isHeard ? since(was, had, shock, clause.why) : null;
    each.push(does);
    guessedWay.push(!!does && does.travel !== null && !clause.length());
  }
  // "My train is cancelled and I will be two hours late": that is how long it takes them, so nobody guesses a longer way.
  const late = each.find((one) => one?.blocks.some(({ not }) => not === null));
  if (late && guessedWay.includes(true)) {
    for (const [i, isGuessed] of guessedWay.entries())
      if (isGuessed) [each[i], guessedWay[i]] = [{ ...each[i]!, blocks: late.blocks, travel: null }, false];
    shock.travel = Math.max(0, ...each.map((one) => one?.travel ?? 0)) || null;
  }
  shock.says = once(heard).join(" ");
  return { shock, each, guessedWay, missed, guessed };
}

/** What has come on top. */
const since = (was: Shock, had: number, now: Shock, says: string): Shock => ({
  says,
  blocks: now.blocks.slice(had),
  add: now.add.slice(was.add.length),
  move: now.move.slice(was.move.length),
  stuck: now.stuck.slice(was.stuck.length),
  travel: now.travel === was.travel ? null : now.travel,
  ...(now.rides && now.rides !== was.rides ? { rides: now.rides } : {}),
});

type Check = {
  when(c: Clause): unknown;
  /** Says whether anything came of it. */
  does(c: Clause): boolean;
  /** When nothing came of it, the sentence may still mean something further down. Without this it was the last try. */
  orGoOn?: true;
};
const orGoOn = true;
const NOT_GOING = /\b(?:isn't|not|won't be|no longer) (?:running|going|happening|on)\b/,
  POSTPONED = /\b(?:postponed|pushed back|moved|rescheduled|put off)\b/;
/** Of what goes by its hour. "The 3 o'clock is ill" is whoever comes at three. When they name who, that person can't. */
const isCalledOff = (c: Clause) =>
  c.byHour!.none ||
  c.sounds(STOPPED) ||
  c.sounds(FULL) ||
  c.sounds(NOT_GOING) ||
  (c.sounds(POSTPONED) && !c.sounds(HAS_LENGTH)) ||
  (c.byHour!.leads && c.sounds(CANT)) ||
  (c.byHour!.leads && c.sounds(ILL) && !c.day.people.some((p) => p.role !== "you" && c.says(p)));
const HAS_LENGTH = /\b(?:hours?|hrs?|minutes?|mins?|h|m)\b/;

/**
 * All the ways to understand a sentence, and the first that fits wins: the most telling ones come first, a plain
 * "late" comes last. Many sentences fit two rows. Where that decides something, the row says which sentence needs it
 * to stand above the other. No sentence in `test/` tells the rest of the order apart.
 */
const CHECKS: readonly Check[] = [
  // Above every other hour: "I can't get to the office before 12" is about where they are, and moves nothing by itself.
  { when: (c) => c.hasTime && (awayIn(c.low) || shutAsAlways(c)), does: notThere, orGoOn },
  {
    when: (c) =>
      c.hasTime && !c.about && isArrival(c.low) && (c.sounds(/\binstead\b/) || arrivesAfter(c.low)),
    does: notThere,
    orGoOn,
  },
  // Above every other hour: in "the client can't do 2, only 4" the last one counts, and "after 4" is no hour yet.
  { when: (c) => c.hasTime && c.sounds(ONLY_WHEN), does: onlyThen, orGoOn },
  { when: (c) => c.hasTime && c.sounds(ONLY_LEFT), does: onlyLeft },
  { when: (c) => c.hasTime && c.sounds(NOT_OUT_BEFORE), does: notOutBefore, orGoOn },
  { when: (c) => c.times.length > 1 && c.sounds(CAN_THEN), does: newTime, orGoOn },
  { when: (c) => c.times[0]?.end && c.sounds(STAY_IN), does: stayIn },
  // Above everything: "the 5:40 train is cancelled" is about that train, and not about how long every way takes. One that is
  // called off has no new hour, unless they name the next one.
  { when: (c) => c.byHour && c.hasTime && !c.sounds(THERE_AT), does: atAnotherHour, orGoOn },
  { when: (c) => c.byHour && !c.hasTime && isCalledOff(c), does: (c) => c.stuck(c.about!) },
  // Above every new time: in "dentist at 3 is running an hour late" the 3 is when it was.
  { when: (c) => c.about && c.sounds(LATE), does: (c) => shift(c) || notStarted(c) },
  { when: (c) => c.about && c.hasTime, does: (c) => hasNewTime(c, c.about!) },
  { when: (c) => c.sounds(IS_OVER) && !c.sounds(LATE), does: () => true },
  { when: (c) => c.sounds(OVERSLEPT), does: overslept },
  // Above LATE: in "running late, the dentist hasn't started yet" it is the dentist who is late.
  { when: (c) => c.sounds(NOT_STARTED), does: notStarted, orGoOn },
  { when: (c) => c.sounds(NOT_THEN), does: notThen, orGoOn },
  // Above MOVED: after "my boss says I start at 7pm" a shift until 2 still ends at 2.
  { when: (c) => (c.sounds(CALLED_IN) || c.sounds(START_NOW)) && c.hasTime, does: calledIn, orGoOn },
  { when: (c) => c.sounds(STAY_ON), does: stayOn, orGoOn },
  { when: (c) => c.sounds(WANTS_ME) && !c.thing(null, { onlyByName: true }), does: wantsMe, orGoOn },
  { when: (c) => c.hasTime && c.sounds(SEES_US), does: seesUs, orGoOn },
  // Above ILL: Mum is in hospital, and that is where they want to be at two.
  { when: (c) => c.hasTime && c.sounds(NEEDS_ME), does: needsMe, orGoOn },
  { when: (c) => c.sounds(NEEDS_A_LIFT), does: needsALift, orGoOn },
  { when: (c) => c.sounds(SENT_HOME) && c.jobs().length, does: (c) => c.stuck(c.jobs().at(-1)!) },
  { when: (c) => c.sounds(LASTS), does: lasts, orGoOn },
  { when: (c) => c.sounds(NEVER_CAME), does: neverCame },
  // Above the rides and STOPPED: "train cancelled, next one gets me in for 10" is about the 10.
  { when: (c) => c.sounds(THERE_AT), does: nowhereUntil },
  // Above NOT_FREE and MOVED: "can't leave the house till the plumber has been, and he is now coming between 3 and 5".
  { when: (c) => c.sounds(WAITING_FOR), does: waitsFor, orGoOn },
  // Above everything about the ways: in "my brother's car broke down" yours is fine.
  { when: (c) => c.sounds(THEIR_RIDE), does: theirRide, orGoOn },
  // Above the rides: a strike of teachers stops no bus.
  { when: (c) => c.sounds(NO_SCHOOL) && c.child(), does: (c) => careFor(c, c.child()!, c.now), orGoOn },
  // Above everything that makes the ways longer: they say how late they are, and that is all there is to it.
  { when: (c) => c.length() && !c.about && c.sounds(LATE_BY_RIDE), does: lateByRide, orGoOn },
  { when: (c) => c.sounds(ON_THE_ROAD), does: slower },
  { when: (c) => c.sounds(/\bdriver\b/) && c.sounds(RIDE_TROUBLE), does: slower },
  { when: (c) => c.sounds(HURT), does: hurt },
  { when: (c) => c.sounds(ILL) || (c.sounds(OFF_SCHOOL) && c.child()), does: ill },
  // In this order, because `hasNewPickup` can't do without a time: "school wants him picked up now".
  { when: (c) => c.sounds(FETCH_NOW) && !c.hasTime, does: (c) => fetch(c, c.child()) },
  { when: (c) => c.sounds(FETCH_NOW), does: hasNewPickup, orGoOn },
  // Above HELD, NOT_FREE and CANT: "the plumber got held up and won't be here till 2" says when he comes.
  // Above NOT_READY: nobody gets into the new flat without its keys, and the movers are at the door.
  { when: (c) => c.hasTime && c.sounds(NO_KEYS), does: notInYet, orGoOn },
  { when: (c) => c.sounds(NOT_READY), does: notReady, orGoOn },
  { when: (c) => !c.about && c.hasTime && c.sounds(READY_AT), does: readyAt, orGoOn },
  { when: (c) => c.hasTime && c.sounds(READY_THEN), does: readyThen, orGoOn },
  // Above the rides, WEATHER and LATE: "Rob is stuck in traffic" makes Rob late, and not your own trips slow.
  { when: (c) => c.sounds(ON_THE_WAY) && !c.hasTime, does: lateGuest, orGoOn },
  { when: (c) => c.sounds(HELD) && (c.named() || !c.sounds(/^\s*(?:he|she|they|it)\b/)), does: held },
  // Above CANT: "Ade can't make it until 10" is not the whole day.
  { when: (c) => c.sounds(NOT_FREE) && c.hasTime && c.named(), does: held },
  { when: (c) => c.sounds(OVER) && c.thing(), does: runsOver },
  // Above LATE: "Nina is running 20 min late" says how late, and who.
  { when: (c) => c.sounds(HAS_LENGTH) && c.sounds(SOONER_LATER), does: shift, orGoOn },
  // Above STOPPED and LATE: "9.05 is cancelled, next one 9.35" still goes, only later. Without a word for moving, a
  // "late" or a "he" has to be about something in the day.
  {
    when: (c) =>
      c.hasTime &&
      (c.sounds(MOVED) ||
        ((c.sounds(LATE) || c.sounds(/\b(?:he|she|it|they)\b/)) && c.thing(null, { people: true }))),
    does: newTime,
    orGoOn,
  },
  { when: (c) => c.hasTime && (c.sounds(THEN_NOW) || c.sounds(HAS_TO_BE)), does: newTime, orGoOn },
  { when: (c) => c.hasTime && (c.sounds(CHILD_OUT) || c.sounds(HALF_DAY)), does: hasNewPickup, orGoOn },
  { when: (c) => c.sounds(MISSED), does: missed },
  { when: (c) => c.sounds(IN_REPAIR), does: notReady },
  // Above the rides: "no trains back after 4" does not make the trips before 4 slow. Above STOPPED: "the airport is
  // shut" is about every flight in the day.
  { when: (c) => c.sounds(NO_SERVICE), does: noService },
  // Above STOPPED: when the "M25 is closed" your trips take longer, and nothing in the day is off.
  {
    when: (c) => isStranded(c.low) || (c.sounds(RIDE) && c.sounds(RIDE_TROUBLE) && !c.sounds(/\bflight\b/)),
    does: slower,
  },
  // Above CANT and STOPPED: "babysitter cancelled" means that somebody has to stay with the children.
  { when: (c) => c.sounds(SITTER) && (c.sounds(CANT) || c.sounds(STOPPED)), does: noSitter },
  { when: (c) => c.sounds(CANT) || c.sounds(NOT_THERE), does: away, orGoOn },
  { when: (c) => c.sounds(STOPPED), does: isOff },
  { when: (c) => c.sounds(WEATHER), does: slower },
  { when: (c) => c.sounds(LATE), does: late },
];

function isUnderstood(c: Clause): boolean {
  for (const { when, does, orGoOn } of CHECKS) {
    if (!when(c)) continue;
    const isDone = does(c);
    if (isDone || !orGoOn) return isDone;
  }
  return false;
}
