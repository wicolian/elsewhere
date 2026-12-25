import { canTake, isFixed } from "../fixed.ts";
import { canBeAtHome, canGoOnline, canRebook, comesFirst, otherSide, SHORTEST, SHORTEST_PART } from "../levers.ts";
import { earliestIn, latestIn } from "../now.ts";
import { isAhead, troubles } from "../problems.ts";
import { HOME } from "../types.ts";
import type { Day, Minute, Thing } from "../types.ts";
import { busy, free, giveTo, options, put } from "./options.ts";
import type { Outcome } from "./options.ts";
import { replay } from "./pulls.ts";

/** Enough for any day a person would type in. It keeps a hopeless day from running forever. */
const MOST_STEPS = 20_000;

/**
 * The last resort, when no sensible plan works: clear the day down to what has to happen, find any way to do that,
 * and put back whatever still fits. Returns null when there is no way at all.
 */
export function rescue(before: Day): Day | null {
  const freedom = freedomIn(before);
  const must = (t: Thing) => isAhead(before, t) && t.firm.includes("today");
  const cleared: Day = {
    ...before,
    things: before.things.map((t) => (!isAhead(before, t) || t.state !== "on" || must(t) ? t : { ...t, state: "off" as const })),
  };
  // What can only happen one way goes first. Whatever can be split among people goes last, around the rest.
  const waiting = before.things.filter(must).sort((a, b) => freedom(a) - freedom(b));
  const base = { ...cleared, things: cleared.things.filter((t) => !waiting.includes(t)) };

  let steps = 0;
  const settle = (day: Day, left: Thing[]): Day | null => {
    const [thing, ...rest] = left;
    if (!thing) return works(before, cleared, day);
    // Several things that can move may only fit in another order, so each of them gets a turn at going first.
    const next = freedom(thing) === 1 ? left.filter((t) => freedom(t) === 1) : [thing];
    for (const turn of next) {
      const others = turn === thing ? rest : left.filter((t) => t !== turn);
      for (const rows of ways(day, turn)) {
        if (++steps > MOST_STEPS) return null;
        const placed = place(day, turn, rows);
        // A full day only gets fuller. What has no room now will not have any later.
        if (troubles(placed).length || !others.every((t) => hasRoom(placed, t))) continue;
        const done = settle(placed, others);
        if (done) return done;
      }
    }
    return null;
  };
  const settled = settle(base, waiting);
  return settled && putBack(before, settled);
}

const place = (day: Day, thing: Thing, rows: Outcome) => put({ ...day, things: [...day.things, thing] }, thing, rows);
function hasRoom(day: Day, thing: Thing): boolean {
  for (const rows of ways(day, thing)) if (!troubles(place(day, thing, rows)).length) return true;
  return false;
}

/** 0: its time is fixed and one person does all of it. 1: it can move. 2: people can share it. */
const freedomIn = (day: Day) => (t: Thing) => (!isFixed(day, t, "time") || canRebook(t) ? 1 : !isFixed(day, t, "who") && t.end - t.start >= 2 * SHORTEST_PART ? 2 : 0);

/** The levers have the last word on whether a day can be reached. */
function works(before: Day, cleared: Day, found: Day): Day | null {
  const inOrder = [...cleared.things.map((t) => found.things.find((f) => f.key === t.key)!), ...found.things.filter((f) => !cleared.things.some((t) => t.key === f.key))];
  const made = replay(before, { ...found, things: inOrder });
  return made && !troubles(made.day, before).length ? made.day : null;
}

/** Every way to do a thing that has to happen, when only the things in `day` are in the way. */
function* ways(day: Day, given: Thing): Generator<Outcome> {
  if (given.state !== "on" && given.start < day.minute) return;
  const thing: Thing = { ...given, state: "on" }, freedom = freedomIn(day)(thing);
  const places = [thing];
  if (canGoOnline(thing) && thing.place !== "online") places.push({ ...thing, place: "online", where: "Online", stuck: null });
  if (canBeAtHome(day, thing) && thing.where !== HOME)
    places.push({ ...thing, place: "home", where: HOME, stuck: null, with: thing.with.filter((p) => day.people.find((x) => x.key === p)?.role !== "desk") });
  // Two adults at one thing is one more than it needs.
  const spare = adults(day, thing).filter((p) => thing.with.includes(p));
  if (spare.length) places.push(...places.map((at) => ({ ...at, with: at.with.filter((p) => !spare.includes(p)) })));

  for (const at of places) {
    for (const who of [thing.doer, ...adults(day, thing)]) {
      const given = who === null || who === thing.doer ? at : giveTo(at, who);
      yield [given];
      if (freedom !== 1) continue;
      for (const minutes of lengths(day, given)) {
        if (at.stuck === null && given.start + minutes > day.minute) yield [{ ...given, end: given.start + minutes }];
        for (const start of starts(day, given)) yield [{ ...given, start, end: start + minutes, stuck: null }];
      }
    }
    // Taking turns does not open a closed place, and it is no help to somebody who has to be there all the time.
    if (freedom === 2 && at.stuck === null && at.with.every((p) => free(busy(day, p, at), at))) yield* relays(day, at);
  }
}
/** Everybody who could do it instead of whoever has it. */
const adults = (day: Day, thing: Thing): string[] => day.people.filter((p) => p.key !== thing.doer && canTake(day, thing, p.key)).map((p) => p.key);
const lengths = (day: Day, t: Thing) => (isFixed(day, t, "time") || t.end - t.start <= SHORTEST ? [t.end - t.start] : [t.end - t.start, SHORTEST]);

/** If a thing fits anywhere, it also fits right at the start of a gap: now, or when something else ends. */
function starts(day: Day, thing: Thing): Minute[] {
  const earliest = Math.max(day.minute, Math.min(earliestIn(day), thing.start));
  const ends = [thing.start, ...day.things.filter((t) => t.state === "on").map((t) => t.end), ...day.blocks.map((b) => b.until)].flatMap((m) => [m, m + day.travel]);
  return [...new Set([earliest, ...ends])].filter((m) => m >= earliest && m <= latestIn(day) && (thing.stuck === null || !canRebook(thing) || m > thing.start) && !otherSide(day, thing, m) && !comesFirst(day, thing, m)).sort((a, b) => Math.abs(a - thing.start) - Math.abs(b - thing.start));
}

/** Adults take turns until the thing is over. A turn that led nowhere is not tried twice. */
function* relays(day: Day, thing: Thing): Generator<Outcome> {
  const team = [...(thing.doer === null ? [] : [thing.doer]), ...adults(day, thing)].map((who) => {
    const theirs = who === thing.doer ? thing : giveTo(thing, who);
    return { theirs, spans: busy(day, who, theirs) };
  });
  const first = Math.max(thing.start + SHORTEST_PART, day.minute);
  const cuts = new Set<Minute>();
  for (let m = Math.ceil(first / 15) * 15; m < thing.end; m += 15) cuts.add(m);
  for (const { spans } of team) for (const s of spans) for (const m of [s.from, s.to]) cuts.add(m).add(m - SHORTEST_PART).add(m + SHORTEST_PART);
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
function putBack(before: Day, saved: Day): Day {
  let day = saved;
  for (const was of [...before.things].sort((a, b) => b.weight - a.weight)) {
    const now = day.things.find((t) => t.key === was.key)!;
    if (now.state !== "off" || was.state !== "on") continue;
    const base = { ...day, things: day.things.map((t) => (t === now ? was : t)) };
    for (const rows of [[was], ...options(base, was)]) {
      const tried = put(base, was, rows);
      if (!troubles(tried, before).length) { day = tried; break; }
    }
  }
  return day;
}
