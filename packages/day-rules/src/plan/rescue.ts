import { isDead } from "../gear.ts";
import { canTake, isFixed } from "../fixed.ts";
import { isPromised, latestStart } from "../due.ts";
import { soonest } from "../here.ts";
import {
  canBeAtHome,
  canGoOnline,
  canShorten,
  canSplit,
  comesFirst,
  readyBefore,
  hasNoRide,
  takesTheBus,
  isOffToday,
  otherSide,
  SHORTEST,
  SHORTEST_PART,
} from "../levers.ts";
import { earliestIn, latestIn } from "../now.ts";
import { isAhead, saidNoTo, troubles } from "../problems.ts";
import { canRebook, nextOne } from "../rebook.ts";
import { HOME } from "../types.ts";
import type { Day, Minute, Thing } from "../types.ts";
import { busy, free, giveTo, hoursOf, options, put, rides } from "./options.ts";
import type { Outcome } from "./options.ts";
import { NOTHING, open } from "./lost.ts";
import type { Lost } from "./lost.ts";
import { replay } from "./pulls.ts";

/** Enough for any day a person would type in. It keeps a hopeless day from running forever. */
const MOST_STEPS = 20_000;
/** When it is already clear that not everything can be saved, a quick look at each half will do. */
export const FEW_STEPS = 1_000;
/** How many ways to look at for every step, on average, before a thing just counts as one that may still fit. */
const LOOKS_PER_STEP = 20;

/** The day before anything was taken out of it. It still knows who is around, and when things end. */
type Whole = { day: Day; ends: Minute[]; looks: number };
const wholeOf = (day: Day, steps: number): Whole => ({
  ...{ day, ends: endsOf(day) },
  looks: steps * LOOKS_PER_STEP,
});

/**
 * The last resort, when no sensible plan works: clear the day down to what has to happen, find any way to do that,
 * and put back whatever still fits. Returns null when there is no way at all, and undefined when it gave up looking.
 */
export function rescue(before: Day, lost: Lost = NOTHING, most = MOST_STEPS): Day | null | undefined {
  const freedom = freedomIn(before);
  const must = (t: Thing) => hasToHappen(before, t) && !lost.has(t.key);
  const cleared: Day = {
    ...before,
    things: before.things.map((t) =>
      !isAhead(before, t) || t.state !== "on" || must(t) || lost.has(t.key)
        ? t
        : { ...t, state: isPromised(before, t) ? ("later" as const) : ("off" as const) },
    ),
  };
  // What can only happen one way goes first. Whatever can be split among people goes last, around the rest.
  const waiting = before.things.filter(must).sort((a, b) => freedom(a) - freedom(b));
  const base = { ...cleared, things: cleared.things.filter((t) => !waiting.includes(t)) };

  const whole = wholeOf(before, most);
  let steps = 0,
    inTurns = false;
  const settle = (day: Day, left: Thing[]): Day | null => {
    const [thing, ...rest] = left;
    if (!thing) return works(before, cleared, day, lost);
    // Several things that can move may only fit in another order, so each of them gets a turn at going first.
    const next = freedom(thing) === 1 ? left.filter((t) => freedom(t) === 1) : [thing];
    for (const turn of next) {
      const others = turn === thing ? rest : left.filter((t) => t !== turn);
      for (const rows of ways(day, turn, whole, inTurns)) {
        if (++steps > most) return null;
        const placed = place(day, turn, rows);
        // A full day only gets fuller. What has no room now will not have any later.
        if (open(troubles(placed), lost).length || !others.every((t) => hasRoom(placed, t, lost, whole)))
          continue;
        const done = settle(placed, others);
        if (done) return done;
      }
    }
    return null;
  };
  let settled = settle(base, waiting);
  // Only when no person can do a whole thing do people take turns. There are thousands of ways to do that.
  if (!settled) {
    [steps, inTurns, whole.looks] = [0, true, most * LOOKS_PER_STEP];
    settled = settle(base, waiting);
  }
  return settled ? putBack(before, settled, lost) : steps > most ? undefined : null;
}

/** Not everything that has to happen can happen. What to give up, so that the rest does: as few things as possible, the small ones first. */
export function givenUp(before: Day): Lost {
  const alone = { ...before, things: before.things.filter((t) => !isAhead(before, t)) };
  const must = before.things.filter((t) => hasToHappen(before, t)).sort((a, b) => a.weight - b.weight);
  const lost = new Set(
    must.filter((t) => !hasRoom(alone, t, NOTHING, wholeOf(before, FEW_STEPS))).map((t) => t.key),
  );
  // Nobody else can sit with her, and nobody else can go to your appointment. No third thing changes that.
  for (const [i, one] of must.entries())
    for (const other of must.slice(i + 1))
      if (!lost.has(one.key) && !lost.has(other.key) && !haveRoom(before, alone, one, other))
        lost.add(one.key).add(other.key);
  while (!rescue(before, lost, FEW_STEPS)) {
    const left = must.filter((t) => !lost.has(t.key));
    const next = left.find((t) => rescue(before, new Set([...lost, t.key]), FEW_STEPS)) ?? left[0];
    if (!next) break;
    lost.add(next.key);
  }
  return lost;
}

/** Whether both of them can happen on a day with nothing else in it. */
function haveRoom(before: Day, alone: Day, one: Thing, other: Thing): boolean {
  const whole = wholeOf(before, FEW_STEPS);
  for (const rows of ways(alone, one, whole)) {
    const placed = place(alone, one, rows);
    if (whole.looks-- <= 0) return true;
    if (!troubles(placed).length && hasRoom(placed, other, NOTHING, whole)) return true;
  }
  return false;
}
const hasToHappen = (day: Day, thing: Thing) => isAhead(day, thing) && isFixed(day, thing, "today");

const place = (day: Day, thing: Thing, rows: Outcome) =>
  put({ ...day, things: [...day.things, thing] }, thing, rows);
/** False is certain. True may only mean that there were too many ways to look at all of them. */
function hasRoom(day: Day, thing: Thing, lost: Lost, whole: Whole): boolean {
  for (const rows of ways(day, thing, whole))
    if (whole.looks-- <= 0 || !open(troubles(place(day, thing, rows)), lost).length) return true;
  return false;
}

/** 0: its time is fixed and one person does all of it. 1: it can move. 2: people can share it. */
const freedomIn = (day: Day) => (t: Thing) =>
  !isFixed(day, t, "time") || canRebook(t)
    ? 1
    : !isFixed(day, t, "who") && canSplit(day, t) && t.end - t.start >= 2 * SHORTEST_PART
      ? 2
      : 0;

/** The levers have the last word on whether a day can be reached. */
function works(before: Day, cleared: Day, found: Day, lost: Lost): Day | null {
  const inOrder = [
    ...cleared.things.map((t) => found.things.find((f) => f.key === t.key)!),
    ...found.things.filter((f) => !cleared.things.some((t) => t.key === f.key)),
  ];
  const made = replay(before, { ...found, things: inOrder });
  return made && !open(troubles(made.day, before), lost).length ? made.day : null;
}

/** When the things end that nobody can move, also the ones that have no place in the new day yet. */
const endsOf = (day: Day) => day.things.filter((t) => isFixed(day, t, "time")).map((t) => t.end);

/** Every way to do a thing that has to happen, when only the things in `day` are in the way. */
function* ways(day: Day, given: Thing, whole: Whole, inTurns = true): Generator<Outcome> {
  if (given.state !== "on" && given.start < day.minute) return;
  const thing: Thing = { ...given, state: "on" },
    freedom = freedomIn(day)(thing);
  const places = [thing];
  if (canGoOnline(day, thing) && thing.place !== "online")
    places.push({ ...thing, place: "online", where: "Online", stuck: null });
  if (canBeAtHome(day, thing) && thing.where !== HOME)
    places.push({
      ...thing,
      place: "home",
      where: HOME,
      stuck: null,
      with: thing.with.filter((p) => day.people.find((x) => x.key === p)?.role !== "desk"),
    });
  // Two adults at one thing is one more than it needs.
  const spare = adults(whole.day, thing).filter((p) => thing.with.includes(p));
  if (spare.length)
    places.push(...places.map((at) => ({ ...at, with: at.with.filter((p) => !spare.includes(p)) })));

  if (hasNoRide(thing) || takesTheBus(thing)) yield* rides(whole.day, thing);

  for (const at of places) {
    for (const who of [thing.doer, ...helpers(whole.day, thing)]) {
      const given = who === null || who === thing.doer ? at : giveTo(at, who);
      yield [given];
      if (freedom !== 1) continue;
      for (const minutes of lengths(day, given)) {
        if (at.stuck === null && given.start + minutes > day.minute)
          yield [{ ...given, end: given.start + minutes }];
        for (const start of starts(day, given, whole))
          yield [{ ...given, start, end: start + minutes, stuck: null }];
      }
    }
  }
  // Taking turns does not open a closed place, and it is no help to somebody who has to be there all the time.
  if (freedom === 2 && inTurns)
    for (const at of places)
      if (at.stuck === null && at.with.every((p) => free(busy(day, p, at), at)))
        yield* relays(day, at, whole.day);
}
/** Everybody who could do it instead of whoever has it. */
const adults = (day: Day, thing: Thing): string[] =>
  day.people.filter((p) => p.key !== thing.doer && canTake(day, thing, p.key)).map((p) => p.key);
/** Everybody of those who can still be asked today. */
const helpers = (day: Day, thing: Thing): string[] =>
  adults(day, thing).filter((key) => !day.people.find((p) => p.key === key)?.saidNo);
const lengths = (day: Day, t: Thing) =>
  !canShorten(day, t) || t.end - t.start <= SHORTEST ? [t.end - t.start] : [t.end - t.start, SHORTEST];

/** If a thing fits anywhere, it also fits right at the start of a gap: now, or when something else ends. */
function starts(day: Day, thing: Thing, whole: Whole): Minute[] {
  if (isOffToday(thing) || hasNoRide(thing) || day.blocks.some((b) => saidNoTo(b, thing))) return [];
  const earliest = Math.max(
      day.minute,
      Math.min(earliestIn(day), thing.start),
      ...[thing.doer, ...thing.with].map((who) => soonest(whole.day, thing, who)),
    ),
    [opens, closes] = hoursOf(day, thing);
  // Near the time it had, and when people do such a thing. The pharmacy at 7 in the morning is the last idea.
  const wish = canRebook(thing) ? nextOne(thing).usual : thing.start;
  const oddness = (m: Minute) => Math.abs(m - wish) + (m < opens || m > closes ? 24 * 60 : 0);
  const ends = [
    thing.start,
    ...(canRebook(thing) ? [nextOne(thing).usual, nextOne(thing).least] : []),
    ...whole.ends,
    ...day.things.filter((t) => t.state === "on").map((t) => t.end),
    ...day.blocks.map((b) => b.until),
  ].flatMap((m) => [m, m + day.travel]);
  return [...new Set([earliest, ...ends])]
    .filter(
      (m) =>
        m >= earliest &&
        m <= latestIn(day) &&
        m <= latestStart(day, thing) &&
        (thing.stuck === null || (canRebook(thing) ? m >= nextOne(thing).least : m !== thing.start)) &&
        !otherSide(day, thing, m) &&
        !(isDead(thing) && m < thing.start + 60) &&
        !comesFirst(day, thing, m) &&
        !readyBefore(day, thing, m),
    )
    .sort((a, b) => oddness(a) - oddness(b));
}

/** Adults take turns until the thing is over. A turn that led nowhere is not tried twice. */
function* relays(day: Day, thing: Thing, whole: Day): Generator<Outcome> {
  const team = [...(thing.doer === null ? [] : [thing.doer]), ...helpers(whole, thing)].map((who) => {
    const theirs = who === thing.doer ? thing : giveTo(thing, who);
    return { theirs, spans: busy(day, who, theirs) };
  });
  const first = Math.max(thing.start + SHORTEST_PART, day.minute);
  const cuts = new Set<Minute>();
  for (let m = Math.ceil(first / 15) * 15; m < thing.end; m += 15) cuts.add(m);
  for (const { spans } of team)
    for (const s of spans)
      for (const m of [s.from, s.to])
        cuts
          .add(m)
          .add(m - SHORTEST_PART)
          .add(m + SHORTEST_PART);
  const inOrder = [...cuts].filter((m) => m >= first && m <= thing.end - SHORTEST_PART).sort((a, b) => b - a);

  const dead = new Set<string>();
  function* from(start: Minute, last: string | null): Generator<Outcome> {
    if (dead.has(`${start} ${last}`)) return;
    let found = false;
    for (const { theirs, spans } of team) {
      if (theirs.doer === last) continue;
      if (free(spans, { start, end: thing.end }) && start > thing.start) {
        found = true;
        yield [{ ...theirs, start, end: thing.end }];
      }
      for (const cut of inOrder) {
        if (cut < start + SHORTEST_PART || !free(spans, { start, end: cut })) continue;
        for (const rest of from(cut, theirs.doer)) {
          found = true;
          yield [{ ...theirs, start, end: cut }, ...rest];
        }
      }
    }
    if (!found) dead.add(`${start} ${last}`);
  }
  yield* from(thing.start, null);
}

/** Bring back what was cleared, the big things first: as it was, or else in the first way that works. */
function putBack(before: Day, saved: Day, lost: Lost): Day {
  let day = saved;
  for (const was of [...before.things].sort((a, b) => b.weight - a.weight)) {
    const now = day.things.find((t) => t.key === was.key)!;
    if (now.state === "on" || was.state !== "on") continue;
    const base = { ...day, things: day.things.map((t) => (t === now ? was : t)) };
    for (const rows of [[was], ...options(base, was)]) {
      const tried = put(base, was, rows);
      if (!open(troubles(tried, before), lost).length) {
        day = tried;
        break;
      }
    }
  }
  return day;
}
