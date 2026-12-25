import type { Kind } from "../kinds.ts";
import { travelBetween } from "../problems.ts";
import type { Minute, Person, Thing } from "../types.ts";
import { agree, clock, doThing, nameThing } from "../words.ts";
import { settle } from "./halves.ts";
import { isCalled } from "./near.ts";
import type { Near } from "./near.ts";
import type { Piece } from "./pieces.ts";
import type { Guessed } from "./read.ts";

/** One thing on its way to becoming a row of the day. */
export type Draft = {
  piece: Piece;
  /** All of it, except its time. */
  thing: Thing;
  kind: Kind | null;
  child: Person | undefined;
  near: Near | null;
};
export type When = { start: Minute; end: Minute; guessed: Guessed[]; /** What we took one way, and could have taken another. */ says: string | null };

const NINE = 9 * 60, EIGHT = 8 * 60, SHORTEST = 15, HALF_A_DAY = 4 * 60, MIDNIGHT = 24 * 60;
/** What people do by a time is done then. But they are at a place by then, and dinner by 7 is on the table: "at the office by 9". */
const BEGINS_BY = /\b(?:office|work|school|nursery|church|airport|station|hotel|check-?(?:in|out)|gate|site|court|leaving|arriving|bedtime|breakfast|lunch|dinner)\b/i;
const AT_A_PLACE = /^\W*(?:(?:i|i've|need|have|got|to|be|get|me|and|then|must|should)\W+)*(?:at|in|there|back|home)\b/i;
/** "Essay due at 5" */
const HANDED_IN = /\b(?:deadline|due|hand in|submit)\b/i;
/** Everybody knows about when these are, also when they are not in the day. */
const MEALS: Record<string, readonly [before: Minute, after: Minute]> = { breakfast: [8 * 60, 9 * 60], lunch: [12 * 60, 14 * 60], dinner: [18 * 60, 20 * 60], supper: [18 * 60, 20 * 60], school: [8.5 * 60, 15.5 * 60] };

/** How long it takes: what they said, or else what such a thing usually takes. */
const usual = ({ piece, thing, kind, child }: Draft): Minute =>
  piece.minutes ?? (child && /^(?:pick|collect|fetch|drop|get|bring|take)\b/i.test(thing.title) ? 15 : (kind?.minutes ?? 60));
const hasTime = ({ piece }: Draft) => piece.time !== null;

/** A time for every draft. Null for what has none, not even a hint. */
export function whenOf(drafts: readonly Draft[], now: Minute, travel: Minute, before: readonly Thing[]): (When | null)[] {
  const timed = drafts.filter(hasTime);
  // Whoever writes 14:20 most likely also means the morning when they write 9:15.
  const is24 = timed.some(({ piece: { time } }) => [time!.start, time!.end].some((c) => c?.digital && c.sure && (c.minute >= 13 * 60 || c.minute < 60)));
  const settled = settle(timed.map((d) => ({ time: d.piece.time!, kind: d.kind, part: d.piece.part, minutes: usual(d), is24 })), now);

  const found: (When | null)[] = drafts.map(() => null);
  const inDay = (): Thing[] => [...before, ...drafts.flatMap((d, i) => (found[i] ? [{ ...d.thing, ...pick(found[i]) }] : []))];
  for (const [n, draft] of timed.entries()) found[drafts.indexOf(draft)] = atItsTime(draft, settled[n]!, now, inDay());
  // "The parcel before 5" with a doctor at 4:30 is the parcel before the doctor.
  for (const draft of timed.filter(isDoneBy)) {
    const i = drafts.indexOf(draft), others = inDay().filter((t) => t.doer === draft.thing.doer && t.title !== draft.thing.title);
    found[i] = earlier(found[i]!, others, (t) => travelBetween({ travel }, t, draft.thing), now);
  }
  // Only now is it clear what "after lunch" and "before the school run" are after and before.
  for (const [i, draft] of drafts.entries()) {
    const last = i > 0 && found[i - 1] ? { ...drafts[i - 1]!.thing, ...pick(found[i - 1]!) } : null;
    found[i] ??= nearItsTime(draft, last, now, travel, inDay());
  }
  return found;
}
const pick = ({ start, end }: When) => ({ start, end });

function atItsTime(draft: Draft, { start, end, other }: ReturnType<typeof settle>[number], now: Minute, others: readonly Thing[]): When {
  const { role } = draft.piece.time!, name = nameThing(draft.thing), guessed: Guessed[] = [];
  let says: string | null = null, from = start, to = end ?? start + usual(draft);
  if (role === "until" || isDoneBy(draft)) {
    to = start;
    // Work until 5 goes on since the thing before it. Cooking by 7 takes as long as cooking takes.
    const since = others.filter((t) => t.doer === draft.thing.doer && t.end < to).reduce((late, t) => Math.max(late, t.end), 0);
    from = draft.piece.minutes || role !== "until" ? to - usual(draft) : Math.max(now, since || Math.min(NINE, to - 30));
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
  return { start: from, end: to, guessed, says };
}

const isDoneBy = ({ piece, thing }: Draft): boolean =>
  (piece.time!.role === "by" && (doThing(thing) !== null || !(BEGINS_BY.test(thing.title) || AT_A_PLACE.test(piece.words)))) || (piece.time!.end === null && HANDED_IN.test(piece.words));

function earlier(when: When, others: readonly Thing[], way: (t: Thing) => Minute, now: Minute): When {
  const minutes = when.end - when.start;
  const clash = others.filter((t) => !t.light && t.end - t.start < HALF_A_DAY && t.start < when.end && when.end - (t.end + way(t)) < Math.min(SHORTEST, minutes)).sort((a, b) => a.start - b.start)[0];
  const end = clash ? clash.start - way(clash) : when.end;
  return clash && end - minutes >= now ? { ...when, start: end - minutes, end, guessed: ["start", "end"] } : when;
}

/** "Then lunch", "groceries after work", "gym tonight": a good guess, if it fits. */
function nearItsTime(draft: Draft, last: Thing | null, now: Minute, travel: Minute, others: readonly Thing[]): When | null {
  const near: Near | null = draft.near ?? (draft.piece.isNext ? { how: "after", what: null } : null);
  if (!near) return null;
  const minutes = usual(draft), mine = others.filter((t) => t.doer === draft.thing.doer && t.state === "on");
  const way = (t: Thing) => travelBetween({ travel }, t, draft.thing);
  let start: Minute, end: Minute | null = null, right: string;

  if (near.how === "about") {
    start = Math.max(near.start, now);
    end = near.end;
    right = "";
  } else if (near.how === "first") {
    const first = mine.filter((t) => t.start >= now).sort((a, b) => a.start - b.start)[0];
    start = first ? Math.min(EIGHT, first.start - way(first) - minutes) : EIGHT;
    right = "first thing";
  } else {
    const { what, how } = near, beside = what === null ? last : (others.filter((t) => isCalled(what, t.title)).at(how === "after" ? -1 : 0) ?? null);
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
  return { ...slot, guessed: ["start", "end"], says: `You gave no time for ${nameThing(draft.thing)}. I put it at ${clock(slot.start)}${right && `, ${right}`}.` };
}

/** Nobody has dinner at three, and nobody is in two places at once. */
function fits(draft: Draft, start: Minute, end: Minute, now: Minute, mine: readonly Thing[], way: (t: Thing) => Minute): { start: Minute; end: Minute } | null {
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
