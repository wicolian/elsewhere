import { isHere, soonest } from "../here.ts";
import { earliestIn, latestIn } from "../now.ts";
import { newPartKey } from "../parts.ts";
import { isPromised, isWaitingFor, latestStart } from "../due.ts";
import { canTake, goesOnWithoutYou, isFixed, isWork } from "../fixed.ts";
import { isBorrowed, isDead, missing, withBorrowed } from "../gear.ts";
import { kindOf } from "../kinds.ts";
import {
  canBeAtHome,
  canGoOnline,
  canShorten,
  canDrive,
  canSplit,
  comesFirst,
  hasNoRide,
  takesTheBus,
  isOffToday,
  otherSide,
  readyBefore,
  SHORTEST_PART,
  theirOwnWay,
} from "../levers.ts";
import { canRebook, nextOne } from "../rebook.ts";
import {
  fitsBlock,
  fitTogether,
  isAhead,
  isAtIt,
  isBusiness,
  canDoNothing,
  saidNoTo,
  lengthOfWay,
  wayBetween,
  wayTo,
} from "../problems.ts";
import { isTheirsToBring } from "../read/window.ts";
import { HOME } from "../types.ts";
import type { Day, Minute, Person, Thing } from "../types.ts";

/** What one thing can turn into: one row, or the parts of a split. The levers allow every one of them. */
export type Outcome = Thing[];
type Span = { from: Minute; to: Minute };

/** So long it takes at the very least until something works again. */
const SOON_ENOUGH = 60;
const QUARTER = 15;
const roundUp = (m: Minute) => Math.ceil(m / QUARTER) * QUARTER;
const roundDown = (m: Minute) => Math.floor(m / QUARTER) * QUARTER;
const length = (t: Thing) => t.end - t.start;
/** Nobody can come sooner than this after you ask. */
const NOTICE = 20;
/** Nobody comes over for a quarter of an hour. */
const SHORTEST_TURN = 30;
const BEDTIME = 20 * 60;
const HOUR = 60;
/** Nobody cooks dinner at three. */
const COOKING = 16.5 * 60;
const IS_OPEN = /^(?:keep .+ open|(?:run |hold |the )?.*\b(?:fair|market|f[eê]te|festival))$/i;
const DINNERTIME = 17 * 60,
  LAST_ORDERS = 23 * 60;
/** A bank picks up the phone between these. */
const OPEN: Span = { from: 9 * 60, to: 18 * 60 };

/** Everything sensible to do about one thing, on a day where the other things stay as they are. `was` is how it began. */
export function options(day: Day, thing: Thing, was: Thing = thing): Outcome[] {
  // Once people share a thing, it only changes hands.
  const isShared =
    thing.key !== was.key ||
    day.things.some((t) => t.key.startsWith(`${was.key}~`) && !was.key.includes("~"));
  return isShared ? hands(day, thing, was) : [...changes(day, thing, was), ...hands(day, thing, was)];
}

function changes(day: Day, thing: Thing, was: Thing): Outcome[] {
  const found: Outcome[] = [];
  // Another day is a question to everybody in it, and so is having it after all.
  const isAsking = day.people.some((p) => p.unasked && isAtIt(thing, p.key));
  if (thing.state !== "on")
    return thing.start >= day.minute && !isAsking ? [[{ ...thing, state: "on" }]] : [];
  if (!isFixed(day, thing, "today")) {
    // Nobody finds a new day for a stand-up or a concert. But you can ask for another exam, because it is yours alone.
    // And a plumber comes back.
    const pointless = isRoutine(thing) || goesOnWithoutYou(thing) || comesFirst(day, thing) !== undefined;
    const missed = pointless || isFixed(day, thing, "time");
    const canWait =
      isFixed(day, thing, "who") ||
      // A clinic finds you another day, also for your mother.
      thing.place === "clinic" ||
      (thing.light && has(day, thing, "desk"));
    if (!isAsking && (!missed || (!pointless && canWait))) found.push([{ ...thing, state: "later" }]);
    if ((missed || isAsking) && !isPromised(day, thing)) found.push([{ ...thing, state: "off" }]);
  }

  if (hasNoRide(thing) || takesTheBus(thing)) found.push(...rides(day, thing));

  if (missing(thing)) found.push([{ ...thing, stuck: null }]);

  const places = [thing];
  const inPlace = thing.where === was.where;
  if (inPlace && thing.place !== "online" && canGoOnline(day, thing))
    places.push({ ...thing, place: "online", where: "Online", stuck: null });
  if (inPlace && thing.where !== HOME && canBeAtHome(day, thing)) places.push(broughtHome(day, thing));
  for (const at of places) {
    if (at !== thing) found.push([at]);
    if (at === thing || !freeFor(day, at))
      for (const moved of otherTimes(day, at)) if (isStillInTime(moved, was)) found.push([moved]);
  }
  return found;
}

/** They wait for the cake at the other end, so it comes a little sooner or later and not at any hour. */
const isStillInTime = (moved: Thing, was: Thing) => {
  const isNear = Math.abs(moved.start - was.start) <= 2 * HOUR;
  // The morning pill is for the morning.
  if ((PILL.test(was.title) || /\bbefore bed(?:time)?\b/i.test(was.title)) && !was.ours) return isNear;
  // Nobody takes their father to the hospital four hours before they expect him.
  if (was.due && was.with.length && DRIVES_THEM.test(was.title)) return moved.end >= was.due.by - HOUR;
  return !isTheirsToBring(was) || was.where === HOME || isNear;
};
const PILL = /\b(?:his|her|a|their) pills?\b/i,
  DRIVES_THEM = /^(?:take|drive|bring)\b.* to\b/i;

/** A taxi always comes. Somebody you know only drives when nothing is in their way. */
export const rides = (day: Day, thing: Thing): Outcome[] =>
  [
    "taxi",
    ...day.people
      .filter(
        (p) =>
          !p.saidNo &&
          canDrive(thing, p) &&
          (!thing.lifts || thing.lifts.includes(p.key)) &&
          free(busy(day, p.key, thing), wayTo(day, thing)),
      )
      .map((p) => p.key),
  ].map((ride) => [{ ...thing, ride, stuck: null }]);

/** Somebody else does it, or a part of it. */
function hands(day: Day, thing: Thing, was: Thing): Outcome[] {
  if (thing.state !== "on") return [];
  // Priya can take over the meeting with Priya. But if she hands it on, she is no longer in it.
  if (thing.doer !== was.doer && was.with.includes(thing.doer ?? "")) return [];
  const found: Outcome[] = [];
  const team = helpers(day, thing, was),
    // "Yes, but only until half past": then the rest of it is somebody else's, however short it is.
    long = (length(thing) >= 90 || hasPartOf(day, thing)) && canSplit(day, thing);
  const later = rigid(day);
  for (const who of team) {
    const given = giveTo(thing, who);
    // Whatever is in their way and can move, moves next.
    if (free(busy(later, who, given), given)) {
      found.push([given]);
      continue;
    }
    // They do it when they are back. But one part of a shared thing can't move away from the others, and whoever said no is not asked again.
    const isWhole = thing.key === was.key && length(thing) === length(was);
    if (isWhole && !isFixed(day, thing, "time") && !hasSaidNo(day, thing, who))
      found.push(
        ...otherTimes(day, given)
          .slice(0, 1)
          .map((moved) => [moved]),
      );
    if (long && !thing.with.includes(who)) found.push(...shared(day, thing, who));
  }
  // Whoever is in it anyway has to be there from start to end, so taking turns with them saves nobody.
  if (long)
    for (const who of team.filter((p) => !thing.with.includes(p))) found.push(...covered(day, thing, who));
  return found;
}

const hasPartOf = (day: Day, thing: Thing) =>
  length(thing) >= 2 * SHORTEST_PART &&
  !!thing.can?.some((who) =>
    day.blocks.some(
      (b) =>
        b.who === who &&
        canDoNothing(b) &&
        b.from < thing.end &&
        b.until > thing.start &&
        (b.from >= thing.start + SHORTEST_PART || b.until <= thing.end - SHORTEST_PART),
    ),
  );

/** The same for everybody who may take it, also when something of theirs is in the way that would have to go first. */
export const takenOver = (day: Day, thing: Thing, was: Thing): Outcome[] =>
  helpers(day, thing, was)
    .filter((who) => !hasSaidNo(day, thing, who))
    .map((who) => [giveTo(thing, who)]);

/** Can do nothing at all just then. That is also how a no is written down. */
const hasSaidNo = (day: Day, thing: Thing, who: string) =>
  day.blocks.some((b) => b.who === who && canDoNothing(b) && b.from < thing.end && b.until > thing.start);
/** Your stand-up, your run, or lunch on your own. */
const isRoutine = (thing: Thing) =>
  (kindOf(thing.title)?.routine ?? false) ||
  (/^(?:lunch|breakfast)\b/i.test(thing.title) && !thing.with.length);
const has = (day: Day, thing: Thing, role: Person["role"]) =>
  thing.with.some((key) => day.people.some((p) => p.key === key && p.role === role));
export const giveTo = (thing: Thing, who: string): Thing => ({
  ...theirOwnWay(thing),
  doer: who,
  with: thing.with.filter((p) => p !== who),
});
const broughtHome = (day: Day, thing: Thing): Thing => ({
  ...thing,
  place: "home",
  where: HOME,
  stuck: null,
  with: thing.with.filter((key) => day.people.find((p) => p.key === key)?.role !== "desk"),
});

/** Who you would really ask: colleagues for work, family and friends for the rest. You can always take it yourself. */
function helpers(day: Day, thing: Thing, was: Thing): string[] {
  const side = isWork(day, was) ? "work" : "home";
  return day.people
    .filter(
      (p) =>
        p.key !== thing.doer &&
        !p.saidNo &&
        (p.role === "you" || p.side === side || !!thing.can?.includes(p.key)) &&
        canTake(day, thing, p.key),
    )
    .map((p) => p.key);
}

/** When a person can't be in this thing, because of everything else today. */
export function busy(day: Day, who: string, thing: Thing): Span[] {
  const spans: Span[] = [{ from: -Infinity, to: soonest(day, thing, who) }];
  for (const other of day.things) {
    if (other.key === thing.key || other.state !== "on" || !isAhead(day, other)) continue;
    if (other.ride === who) {
      // Dad drives you to the pitch, so he is not at home with Leo then.
      const { start, end } = wayTo(day, other);
      spans.push({ from: start, to: end });
    }
    if (!isAtIt(other, who) || fitTogether(thing, other)) continue;
    spans.push({
      from: other.start - wayBetween(day, thing, other),
      to: other.end + wayBetween(day, other, thing),
    });
  }
  for (const block of day.blocks) {
    if (block.who === who && saidNoTo(block, thing)) return [{ from: -Infinity, to: Infinity }];
    if (block.who !== who || (block.until <= day.minute && !isHere(day, block)) || fitsBlock(thing, block))
      continue;
    const travel = block.where === null || thing.place === "online" ? 0 : lengthOfWay(day, thing);
    spans.push({ from: block.from - travel, to: block.until + travel });
  }
  if (thing.off) spans.push({ from: thing.off.from, to: thing.off.until });
  return spans.sort((a, b) => a.from - b.from);
}
export const free = (spans: Span[], thing: { start: Minute; end: Minute }) =>
  spans.every((s) => s.to <= thing.start || s.from >= thing.end);

const everybody = (day: Day, thing: Thing) =>
  [thing.doer, ...thing.with].filter(
    (key): key is string =>
      key !== null && !isWaitingFor(thing, key) && day.people.some((p) => p.key === key && !isBusiness(p)),
  );
const allBusy = (day: Day, thing: Thing) => everybody(day, thing).flatMap((who) => busy(day, who, thing));
const freeFor = (day: Day, thing: Thing) => thing.stuck === null && free(allBusy(day, thing), thing);

/** When people start such a thing. Work that we know nothing about happens in the daytime. */
export function hoursOf(day: Day, thing: Thing): [Minute, Minute] {
  const kind = kindOf(thing.title),
    // A soundcheck at five can be at six.
    late = thing.start >= 16 * HOUR ? Math.min(thing.start + 2 * HOUR, 21 * HOUR) : 0,
    [from, to] = kind?.hours ?? [8 * HOUR, Math.max(isWork(day, thing) ? 17 * HOUR : 19 * HOUR, late)];
  // Nobody books a table for nine, but with a friend who is stuck at work until eight you may eat then.
  const isLate = kind?.place === "food" && thing.start >= DINNERTIME && thing.with.length > 0;
  const isCooking = /\b(?:dinner|supper)\b/i.test(thing.title) && kind?.place === "home";
  // A deadline that costs three hours is worth getting up for.
  const isEarly = !!thing.due && !thing.with.length && thing.where === HOME && length(thing) >= 2 * HOUR;
  return [
    isCooking ? COOKING : isEarly ? Math.min(from, 7 * HOUR) : from,
    isLate ? Math.max(to, LAST_ORDERS - length(thing)) : to,
  ];
}

/** The gaps between busy spans, inside a window. */
function gaps(spans: Span[], window: Span): Span[] {
  const found: Span[] = [];
  let from = window.from;
  for (const s of [...spans].sort((a, b) => a.from - b.from)) {
    if (s.from > from) found.push({ from, to: Math.min(s.from, window.to) });
    from = Math.max(from, s.to);
  }
  found.push({ from, to: window.to });
  return found.filter((g) => g.to > g.from);
}

/** Other times for it today: a new start, a late start, or an early end. */
function otherTimes(day: Day, thing: Thing): Thing[] {
  if ((isFixed(day, thing, "time") && !canRebook(thing)) || isOffToday(thing) || hasNoRide(thing)) return [];
  if (isRoutine(thing) && thing.with.length) return [];
  const spans = allBusy(day, thing);
  // Somebody else can sit with a sleeping child, so a time during that is worth trying too.
  const coverable = everybody(day, thing).flatMap((who) =>
    busy(
      without(day, (t) => t.light && !isFixed(day, t, "who")),
      who,
      thing,
    ),
  );
  const hours = hoursOf(day, thing);
  const earliest = Math.max(
    roundUp(day.minute + NOTICE),
    earliestIn(day),
    canRebook(thing) ? nextOne(thing).usual : 0,
  );
  const window: Span = {
    from: Math.max(earliest, Math.min(hours[0], thing.start)),
    to: Math.min(latestIn(day), Math.max(hours[1], thing.start)) + length(thing),
  };
  if (has(day, thing, "desk") && thing.place !== "food")
    [window.from, window.to] = [
      Math.max(window.from, Math.min(OPEN.from, thing.start)),
      Math.min(window.to, Math.max(OPEN.to, thing.end)),
    ];
  window.to = Math.min(window.to, latestStart(day, thing) + length(thing));
  if (has(day, thing, "child")) window.to = Math.min(window.to, Math.max(BEDTIME, thing.end));

  const starts = new Set<Minute>();
  for (const gap of [...gaps(spans, window), ...gaps(coverable, window)]) {
    const last = gap.to - length(thing);
    if (last < gap.from) continue;
    const nearest = Math.min(Math.max(thing.start, gap.from), last);
    // People meet at quarter past, not at 2:20. Only a tight gap gets an odd time.
    const round = [
      nearest === thing.start ? nearest : roundUp(nearest),
      roundUp(gap.from),
      roundDown(last),
    ].filter((m) => m >= gap.from && m <= last);
    for (const start of round.length ? round : [nearest])
      if (
        start !== thing.start &&
        !otherSide(day, thing, start) &&
        !comesFirst(day, thing, start) &&
        !readyBefore(day, thing, start)
      )
        starts.add(start);
  }
  // A dead laptop is as dead a quarter of an hour later.
  if (thing.stuck !== null && !canRebook(thing))
    for (const start of starts)
      if (start < thing.start ? isDead(thing) : start - thing.start < SOON_ENOUGH) starts.delete(start);
  // Later than people usually eat is only for when it has to be, so not a minute later than that.
  const usual = Math.max(kindOf(thing.title)?.hours[1] ?? hours[1], thing.start),
    soonestLate = Math.min(...[...starts].filter((start) => start > usual));
  // The cafe opens when it opens. It can close early.
  const moved = (IS_OPEN.test(thing.title) ? [] : [...starts])
    .filter((start) => start <= usual || start === soonestLate)
    .sort((a, b) => Math.abs(a - thing.start) - Math.abs(b - thing.start))
    .slice(0, 4)
    .map((start) => ({ ...thing, start, end: start + length(thing), stuck: null }));
  // You can leave work early, but nobody gives half a pitch.
  const long = length(thing) >= 180;
  if (
    thing.start < day.minute ||
    thing.stuck !== null ||
    (thing.weight === 3 && !long) ||
    !canShorten(day, thing)
  )
    return moved;

  const enough = Math.max(QUARTER, length(thing) / (long ? 3 : 2));
  const fits = [
    { from: thing.start, to: thing.end },
    { from: thing.start - HOUR, to: thing.end + HOUR },
  ].flatMap((around) =>
    gaps(spans, { from: Math.max(around.from, window.from), to: Math.min(around.to, window.to) }).filter(
      (g) => g.to - g.from >= enough && g.to - g.from < length(thing),
    ),
  );
  return [...moved, ...fits.map((g) => ({ ...thing, start: g.from, end: g.to }))];
}
/** Lunch with Dad does not stop Dad from helping: lunch can still move. So this is the day without what can give. */
const rigid = (day: Day) => without(day, (t) => t.weight < 3 && !isFixed(day, t, "time"));
export const without = (day: Day, gone: (t: Thing) => boolean): Day => ({
  ...day,
  things: day.things.filter((t) => !gone(t)),
});

/** Somebody takes the part they are free for, and whoever had it keeps the rest. */
function shared(day: Day, thing: Thing, who: string): Outcome[] {
  return gaps(busy(day, who, giveTo(thing, who)), { from: thing.start, to: thing.end }).flatMap((g) =>
    cut(day, thing, who, g, g),
  );
}

/** Somebody covers just the time in which whoever has it is needed elsewhere, or from then on, or up to then. */
function covered(day: Day, thing: Thing, who: string): Outcome[] {
  if (thing.doer === null) return [];
  const whole = { from: thing.start, to: thing.end };
  const given = giveTo(thing, who);
  return [day, rigid(day)].flatMap((d) =>
    coveredIn(day, thing, who, whole, gaps(busy(d, who, given), whole)),
  );
}

function coveredIn(day: Day, thing: Thing, who: string, whole: Span, theirs: Span[]): Outcome[] {
  return merge(busy(day, thing.doer!, thing)).flatMap((away) => {
    const span = { from: Math.max(away.from, whole.from), to: Math.min(away.to, whole.to) };
    const g = theirs.find((t) => t.from <= span.from && t.to >= span.to);
    if (!g || span.from >= span.to) return [];
    return [span, { from: span.from, to: g.to }, { from: g.from, to: span.to }].flatMap((s) =>
      cut(day, thing, who, s, g),
    );
  });
}

function merge(spans: Span[]): Span[] {
  const found: Span[] = [];
  for (const s of spans) {
    const last = found[found.length - 1];
    if (last && s.from <= last.to) last.to = Math.max(last.to, s.to);
    else found.push({ ...s });
  }
  return found;
}

/** Give `who` the time in `span`, at round times where they are free for that. */
function cut(day: Day, thing: Thing, who: string, span: Span, theirs: Span): Outcome[] {
  let from = roundDown(span.from) >= theirs.from ? roundDown(span.from) : span.from;
  let to = roundUp(span.to) <= theirs.to ? roundUp(span.to) : span.to;
  if (from < Math.max(thing.start, day.minute) + SHORTEST_TURN) from = thing.start;
  if (to > thing.end - SHORTEST_TURN) to = thing.end;
  if (
    from < theirs.from ||
    to > theirs.to ||
    to - from < SHORTEST_TURN ||
    (from === thing.start && to === thing.end)
  )
    return [];
  const part = (start: Minute, end: Minute, base: Thing) => ({ ...base, start, end });
  const parts = [part(from, to, giveTo(thing, who))];
  if (from > thing.start) parts.unshift(part(thing.start, from, thing));
  if (to < thing.end) parts.push(part(to, thing.end, thing));
  return [parts];
}

/** The day with one thing turned into an outcome. The first part keeps the key. */
export function put(day: Day, old: Thing, rows: Outcome): Day {
  if (rows.length === 1 && rows[0]!.start === old.start && isBorrowed(old, rows[0]!))
    return withBorrowed(day, old);
  const things: Thing[] = [];
  let next = { ...day, things: day.things };
  for (const [i, row] of rows.entries()) {
    const key = i === 0 ? old.key : newPartKey(next, old.key);
    things.push({ ...row, key });
    next = { ...next, things: [...next.things, things[i]!] };
  }
  return { ...day, things: day.things.flatMap((t) => (t.key === old.key ? things : [t])) };
}
