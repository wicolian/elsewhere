import type { Kind } from "../kinds.ts";
import { fitTogether, travelBetween } from "../problems.ts";
import { HOME } from "../types.ts";
import type { Minute, Person, Thing } from "../types.ts";
import { agree, clock, doThing, nameThing } from "../words.ts";
import { PLANNED_IN, settle } from "./halves.ts";
import type { PartOfDay } from "./halves.ts";
import { isCalled } from "./near.ts";
import type { Near } from "./near.ts";
import type { Piece } from "./pieces.ts";
import type { Guessed } from "./read.ts";
import type { Time } from "./times.ts";

/** One thing on its way to becoming a row of the day. */
export type Draft = {
  piece: Piece;
  /** All of it, except its time. */
  thing: Thing;
  kind: Kind | null;
  child: Person | undefined;
  near: Near | null;
  /** Who it has to be ready for, when they said by when. */
  waits: string | null;
  /** The school wants them fetched, and a school is only open by day. */
  byDay?: boolean;
};
export type When = {
  start: Minute;
  end: Minute;
  guessed: Guessed[];
  /** What we took one way, and could have taken another. */ says: string | null;
  /** They only said by when. */
  due?: { by: Minute; begins?: true };
};

const NINE = 9 * 60,
  EIGHT = 8 * 60,
  SHORTEST = 15,
  HALF_A_DAY = 4 * 60,
  MIDNIGHT = 24 * 60;
/** What people do by a time is done then. But they are at a place by then, and dinner by 7 is on the table: "at the office by 9". */
const BEGINS_BY =
  /\b(?:(?<!\bpost )office|work|school|nursery|church|airport|station|hotel|check-?(?:in|out)|gate|site|court|leaving|arriving|bedtime|breakfast|lunch|dinner)\b/i;
const AT_A_PLACE =
  /^\W*(?:(?:i|i've|need|have|got|to|be|get|me|and|then|must|should)\W+)*(?:at|in|there|back|home)\b/i;
/** "Get to Lily's recital by 4", and not "get to work on the slides by 4" */
const GETS_THERE = /\b(?:get|getting|be|arrive|make it) (?:to|at|in) (?!work on|bed\b|grips)/i;
const CHECK_IN = /\bcheck.?in\b/i;
/** "Essay due at 5" */
const HANDED_IN = /\b(?:deadline|due|hand in|submit)\b/i;
/** Everybody knows about when these are, also when they are not in the day. */
const MEALS: Record<string, readonly [before: Minute, after: Minute]> = {
  breakfast: [8 * 60, 9 * 60],
  lunch: [12 * 60, 14 * 60],
  dinner: [18 * 60, 20 * 60],
  supper: [18 * 60, 20 * 60],
  school: [8.5 * 60, 15.5 * 60],
};

/** Over as soon as it begins. */
const A_MOMENT = /^(?:arriving home|leaving)$/i;
const A_BREAK = /^(?:(?:my|a|the|short|quick) )*break$/i;
/** How long it takes: what they said, or else what such a thing usually takes. */
const usual = ({ piece, thing, kind, child }: Draft): Minute =>
  piece.minutes ??
  (child && /^(?:pick|collect|fetch|drop|get|bring|take)\b/i.test(thing.title)
    ? 15
    : A_MOMENT.test(thing.title)
      ? 10
      : A_BREAK.test(thing.title)
        ? 30
        : (kind?.minutes ?? 60));
const hasTime = ({ piece }: Draft) => piece.time !== null;

/** A time for every draft. Null for what has none, not even a hint. */
export function whenOf(
  drafts: readonly Draft[],
  now: Minute,
  travel: Minute,
  before: readonly Thing[],
  comes: ReadonlyMap<Draft, { isNew: boolean }> = new Map(),
): (When | null)[] {
  const timed = drafts.filter(hasTime);
  // Whoever writes 14:20 most likely also means the morning when they write 9:15.
  const is24 = timed.some(({ piece: { time } }) =>
    [time!.start, time!.end].some((c) => c?.digital && c.sure && (c.minute >= 13 * 60 || c.minute < 60)),
  );
  for (const d of timed) d.piece = { ...d.piece, time: untilMorning(d, d === drafts.at(-1), now) };
  // A check-in before a flight is at the airport, and that opens early. The hotel is for the afternoon.
  const isToBoard = (d: Draft) =>
    CHECK_IN.test(d.thing.title) &&
    !/\bhotel\b/i.test(d.thing.title) &&
    timed
      .slice(timed.indexOf(d) + 1)
      .some((next) => /\b(?:flight|fly|plane|ferry)\b/i.test(next.thing.title));
  const settled = settle(
    timed.map((d) => ({
      time: d.piece.time!,
      hours: isToBoard(d) ? [4 * 60, 22 * 60] : d.byDay ? [7 * 60, 18 * 60] : undefined,
      kind:
        d.kind && (NIGHT.test(d.thing.title) || IN_BED.test(d.thing.title))
          ? { ...d.kind, hours: AT_NIGHT }
          : d.kind,
      part: d.piece.part,
      minutes: usual(d),
      is24,
      opens: d.piece.opens,
      apart: comes.get(d)?.isNew || d.byDay,
    })),
    now,
  );

  const found: (When | null)[] = drafts.map(() => null);
  const inDay = (): Thing[] => [
    ...before,
    ...drafts.flatMap((d, i) => (found[i] ? [{ ...d.thing, ...pick(found[i]) }] : [])),
  ];
  for (const [n, draft] of timed.entries())
    found[drafts.indexOf(draft)] = atItsTime(draft, settled[n]!, now, inDay());
  // "The parcel before 5" with a doctor at 4:30 is the parcel before the doctor.
  for (const draft of timed.filter(isDoneBy)) {
    const i = drafts.indexOf(draft),
      others = inDay().filter((t) => t.doer === draft.thing.doer && t.title !== draft.thing.title);
    found[i] = earlier(found[i]!, others, (t) => travelBetween({ travel }, t, draft.thing), now);
  }
  // Only now is it clear what "after lunch" and "before the school run" are after and before.
  for (const [i, draft] of drafts.entries()) {
    const last = i > 0 && found[i - 1] ? { ...drafts[i - 1]!.thing, ...pick(found[i - 1]!) } : null;
    found[i] ??= nearItsTime(draft, last, now, travel, inDay());
  }
  placeInTheirPart(drafts, found, now, travel, inDay);
  // Lunch without a time is at lunch time, in the gap that the others leave. On its own it is no plan yet.
  if (inDay().length)
    for (const [i, draft] of drafts.entries())
      found[i] ??= atUsualHour(
        draft,
        {
          from: found.slice(0, i).findLast(Boolean)?.end ?? 0,
          to: found.slice(i + 1).find(Boolean)?.start ?? MIDNIGHT,
        },
        now,
        travel,
        inDay(),
      );
  return found;
}

const partOf = ({ piece, near }: Draft): PartOfDay | null => (near?.how === "in" ? near.part : piece.under);

/** "Morning: emails, laundry": each in the middle of its share of what is free then. */
function placeInTheirPart(
  drafts: readonly Draft[],
  found: (When | null)[],
  now: Minute,
  travel: Minute,
  inDay: () => Thing[],
): void {
  for (const part of ["morning", "afternoon", "evening"] as const) {
    const [from, to] = PLANNED_IN[part],
      all = { from: Math.max(from, now), to },
      timed = [...found];
    /** "Nap, pick up Leo at 3, homework": in the order they were said, unless there is no room for it. */
    const between = (i: number): Stretch => {
      const last = timed.slice(0, i).findLast(Boolean),
        next = timed.slice(i + 1).find(Boolean);
      const own = {
        from: last && last.end < to ? Math.max(all.from, last.end) : all.from,
        to: next && next.start > all.from ? Math.min(to, next.start) : to,
      };
      return own.to - own.from >= usual(drafts[i]!) ? own : all;
    };
    const waiting = drafts.flatMap((draft, i) =>
      !timed[i] && partOf(draft) === part ? [{ draft, i, within: between(i) }] : [],
    );
    const others = inDay();
    for (const { draft, i, within } of waiting) {
      const sharing = waiting.filter((w) => w.within.from === within.from && w.within.to === within.to);
      // At work all day, with emails in the morning: that is at work, and not before it.
      const busy = others.filter(
        (t) =>
          t.doer === draft.thing.doer &&
          !(t.end - t.start >= HALF_A_DAY && fitTogether({ ...t, light: true }, draft.thing)),
      );
      const free = longestFree(within, busy, (t) => travelBetween({ travel }, t, draft.thing));
      const share = (free.to - free.from) / sharing.length,
        minutes = Math.min(usual(draft), share),
        middle = free.from + (sharing.findIndex((w) => w.i === i) + 0.5) * share;
      if (minutes < SHORTEST) continue;
      const start = Math.max(free.from, Math.floor((middle - minutes / 2) / SHORTEST) * SHORTEST);
      found[i] = {
        start,
        end: start + minutes,
        guessed: ["start", "end"],
        says: `You only said "${part}" for ${nameThing(draft.thing)}. I put it at ${clock(start)}.`,
      };
    }
  }
}
type Stretch = { from: Minute; to: Minute };
function longestFree(within: Stretch, busy: readonly Thing[], way: (t: Thing) => Minute): Stretch {
  let best: Stretch = { from: within.from, to: within.from },
    from = within.from;
  const upTo = (to: Minute) => {
    if (to - from > best.to - best.from) best = { from, to };
  };
  for (const t of [...busy].sort((a, b) => a.start - b.start)) {
    upTo(Math.min(t.start - way(t), within.to));
    from = Math.max(from, t.end + way(t));
  }
  upTo(within.to);
  return best;
}

/** When people do these, when they do not say so. */
const USUAL_HOURS: readonly (readonly [RegExp, Minute])[] = [
  [/^breakfast\b/i, 8 * 60],
  [/^brunch\b/i, 11 * 60],
  [/^(?:quick )?lunch\b/i, 12.5 * 60],
  [/^(?:early )?(?:dinner|supper)\b/i, 19 * 60],
  [/^(?:early )?morning /i, 7 * 60],
  [/^evening /i, 19 * 60],
];
const EATING = /\b(?:breakfast|brunch|lunch|dinner|supper)\b/i;
const AROUND = 90,
  SHORTER = [45, 30],
  MOST_OF_A_DAY = 6 * 60;

/** With somebody else, only they know the time they agreed on. */
function atUsualHour(
  draft: Draft,
  between: { from: Minute; to: Minute },
  now: Minute,
  travel: Minute,
  others: readonly Thing[],
): When | null {
  const { thing, kind, piece } = draft,
    { title } = thing,
    hour = USUAL_HOURS.find(([what]) => what.test(title))?.[1];
  if (
    hour === undefined ||
    thing.with.length ||
    / with /i.test(title) ||
    !kind ||
    !(kind.routine || EATING.test(title))
  )
    return null;
  const mine = others.filter((t) => t.doer === thing.doer && t.state === "on" && !t.light),
    isLong = (t: Thing) => t.end - t.start >= MOST_OF_A_DAY;
  const busy = mine.filter((t) => !isLong(t));
  /** The thing as it is when it begins then, or null when there is no room for it. */
  const placed = (start: Minute, end: Minute): Thing | null => {
    if (start < Math.max(now, kind.hours[0]) || start > kind.hours[1] || Math.abs(start - hour) > AROUND)
      return null;
    const near = mine.find((t) => t.start < end && t.end > start - travel);
    const there = EATING.test(title) && near ? eatenAt(thing, near) : thing,
      way = (t: Thing) => travelBetween({ travel }, t, there);
    return busy.every((t) => t.end + way(t) <= start || t.start - way(t) >= end) ? there : null;
  };
  const cost = (start: Minute, end: Minute) =>
    Math.abs(start - hour) + (start >= between.from && end <= between.to ? 0 : AROUND);
  for (const minutes of [usual(draft), ...(piece.minutes ? [] : SHORTER.filter((m) => m < usual(draft)))]) {
    const starts = [
      hour,
      ...busy.flatMap((t) => [
        t.end,
        t.end + travel,
        ...[0, travel].map((way) => Math.floor((t.start - way - minutes) / 15) * 15),
      ]),
    ];
    const [start] = starts
      .filter((at) => placed(at, at + minutes))
      .sort((a, b) => cost(a, a + minutes) - cost(b, b + minutes));
    if (start === undefined) continue;
    draft.thing = placed(start, start + minutes)!;
    return {
      start,
      end: start + minutes,
      guessed: ["start", "end"],
      says: `You gave no time for ${nameThing(thing)}. I put it at ${clock(start)}.`,
    };
  }
  return null;
}
/** Lunch right after a meeting is where the meeting was. Nobody said that they go out for it. */
function eatenAt(meal: Thing, { place, where }: Thing): Thing {
  if (place === "online") return { ...meal, place: "home", where: HOME };
  return ["home", "work", "school"].includes(place) ? { ...meal, place, where } : meal;
}

/** What people do at night, whatever else goes by such a word. */
const NIGHT = /\b(?:night|bar|club|evening) (?:shift|duty)\b|\bnights\b/i,
  IN_BED = /^bedtime\b/i,
  AT_NIGHT: [Minute, Minute] = [17 * 60, MIDNIGHT],
  SMALL_HOURS = 5 * 60;
/** "Night shift until 7" is seven in the morning: today's when the day goes on after it, and tomorrow's when it comes last. So is "bar until 2 am". */
function untilMorning({ piece, thing }: Draft, isLast: boolean, now: Minute): Time {
  const time = piece.time!,
    { minute, sure } = time.start;
  if (time.role !== "until" || time.end) return time;
  const ends = (at: Minute): Time => ({ ...time, start: { ...time.start, minute: at, sure: true } });
  if (NIGHT.test(thing.title) && minute <= 12 * 60)
    return ends(now >= minute && isLast ? minute + MIDNIGHT : minute);
  return sure && minute < SMALL_HOURS && minute <= now ? ends(minute + MIDNIGHT) : time;
}
const pick = ({ start, end }: When) => ({ start, end });

function atItsTime(
  draft: Draft,
  { start, end, other }: ReturnType<typeof settle>[number],
  now: Minute,
  others: readonly Thing[],
): When {
  const { role } = draft.piece.time!,
    name = nameThing(draft.thing),
    guessed: Guessed[] = [];
  let says: string | null = null,
    from = start,
    to = end ?? start + usual(draft);
  if (role === "until" || isDoneBy(draft)) {
    to = start;
    // Work until 5 goes on since the thing before it. Cooking by 7 takes as long as cooking takes.
    const since = others
      .filter((t) => t.doer === draft.thing.doer && t.end < to)
      .reduce((late, t) => Math.max(late, t.end), 0);
    const isOvernight = to > MIDNIGHT || to <= now;
    from =
      draft.piece.minutes || role !== "until" || isOvernight
        ? Math.max(to - usual(draft), to > now ? now : 0)
        : Math.max(now, since || Math.min(NINE, to - 30));
    from = from < to ? from : to - SHORTEST;
    guessed.push("start");
  } else if (role === "after") {
    guessed.push("start", "end");
    says = `You said ${name} ${agree(draft.thing, "is")} after ${clock(start)}. I put it at ${clock(start)}.`;
  } else if (end === null && !draft.piece.minutes) guessed.push("end");
  if (other !== null) {
    guessed.push("half");
    says = `Is ${name} at ${clock(start)} or ${clock(other)}? I took ${clock(start)}.`;
  }
  const due = isDoneBy(draft)
    ? { by: to }
    : role === "by" && end === null
      ? { by: from, begins: true as const }
      : null;
  return { start: from, end: to, guessed, says, ...(due ? { due } : {}) };
}

/** They said by when, and not when. */
export const isBy = ({ time, words }: Piece): boolean =>
  time !== null && time.end === null && (time.role === "by" || HANDED_IN.test(words));
const isDoneBy = ({ piece, thing }: Draft): boolean =>
  (piece.time!.role === "by" &&
    (doThing(thing) !== null ||
      !(BEGINS_BY.test(thing.title) || AT_A_PLACE.test(piece.words) || GETS_THERE.test(piece.words)))) ||
  (piece.time!.end === null && HANDED_IN.test(piece.words));

function earlier(when: When, others: readonly Thing[], way: (t: Thing) => Minute, now: Minute): When {
  const minutes = when.end - when.start;
  const clash = others
    .filter(
      (t) =>
        !t.light &&
        t.end - t.start < HALF_A_DAY &&
        t.start < when.end &&
        when.end - (t.end + way(t)) < Math.min(SHORTEST, minutes),
    )
    .sort((a, b) => a.start - b.start)[0];
  const end = clash ? clash.start - way(clash) : when.end;
  return clash && end - minutes >= now
    ? { ...when, start: end - minutes, end, guessed: ["start", "end"] }
    : when;
}

/** "Then lunch", "groceries after work", "gym tonight": a good guess, if it fits. */
function nearItsTime(
  draft: Draft,
  last: Thing | null,
  now: Minute,
  travel: Minute,
  others: readonly Thing[],
): When | null {
  const near: Near | null = draft.near ?? (draft.piece.isNext ? { how: "after", what: null } : null);
  if (!near || near.how === "in") return null;
  const minutes = usual(draft),
    mine = others.filter((t) => t.doer === draft.thing.doer && t.state === "on");
  const way = (t: Thing) => travelBetween({ travel }, t, draft.thing);
  let start: Minute,
    end: Minute | null = null,
    right: string;

  if (near.how === "about") {
    start = Math.max(near.start, now);
    end = near.end;
    right = "";
  } else if (near.how === "first") {
    const first = mine.filter((t) => t.start >= now).sort((a, b) => a.start - b.start)[0];
    start = first ? Math.min(EIGHT, first.start - way(first) - minutes) : EIGHT;
    right = "first thing";
  } else {
    const { what, how } = near,
      beside =
        what === null
          ? last
          : (others.filter((t) => isCalled(what, t.title)).at(how === "after" ? -1 : 0) ?? null);
    const meal = what && MEALS[what.toLowerCase()];
    // "Groceries before that" could be any time of the morning.
    if (what === null && how === "before") return null;
    if (beside) start = how === "after" ? beside.end + way(beside) : beside.start - way(beside) - minutes;
    else if (meal) start = how === "after" ? meal[1] : meal[0] - minutes;
    else return null;
    right = beside ? `right ${how} ${nameThing(beside)}` : `${how} ${what}`;
  }
  const slot = fits(draft, start, end ?? start + minutes, now, mine, way);
  if (!slot) return null;
  return {
    ...slot,
    guessed: ["start", "end"],
    says: `You gave no time for ${nameThing(draft.thing)}. I put it at ${clock(slot.start)}${right && `, ${right}`}.`,
  };
}

/** Nobody has dinner at three, and nobody is in two places at once. */
function fits(
  draft: Draft,
  start: Minute,
  end: Minute,
  now: Minute,
  mine: readonly Thing[],
  way: (t: Thing) => Minute,
): { start: Minute; end: Minute } | null {
  const hours = draft.kind?.hours;
  if (start < now || end > MIDNIGHT || (hours && (start < hours[0] || start > hours[1]))) return null;
  // A stand-up can be in the middle of a working day, and so can this.
  const busy = mine.filter((t) => !t.light && t.end - t.start < HALF_A_DAY).sort((a, b) => a.start - b.start);
  for (const t of busy) {
    if (t.end <= start || t.start >= end + way(t)) continue;
    if (t.start - way(t) - start < SHORTEST) return null;
    end = Math.min(end, t.start - way(t));
  }
  return { start, end };
}
