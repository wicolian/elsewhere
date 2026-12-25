import { kindOf } from "../kinds.ts";
import type { Kind } from "../kinds.ts";
import { travelBetween } from "../problems.ts";
import type { Day, Minute, Person, Shock, Thing } from "../types.ts";
import { agree, clock, doThing, isLift, nameThing, upper } from "../words.ts";
import { settle } from "./halves.ts";
import { People } from "./people.ts";
import { clauses, piecesIn } from "./pieces.ts";
import type { Piece } from "./pieces.ts";
import { flat, inside } from "./text.ts";
import type { Span } from "./text.ts";
import { deskOf, firmOf, placeOf, titleOf } from "./things.ts";
import { lengthsIn } from "./times.ts";
import { soundsWrong, wrongWith } from "./wrong.ts";

export type Reading = {
  /** The day it is about, with everything new in it. What went wrong is not in it yet: `applyShock(day, shock)`. */
  day: Day;
  shock: Shock | null;
  /** Which stretch of the text became which thing. `thing` is null where the text says what went wrong. */
  pieces: (Span & { thing: string | null; guessed: Guessed[] })[];
  /** What it left out, and what it took one way when another was as good. In the order of the text. */
  unsure: (Span & { kind: "left out" | "guessed"; says: string })[];
};
/** half: morning or evening. start: right after the thing before. end: how long such a thing takes. */
export type Guessed = "half" | "start" | "end";

/** Longer than any day somebody types in. The rest is not read. */
const MOST = 4000;
/** Minutes between two places, when nobody said. */
const TRAVEL = 20;
const NINE = 9 * 60;
const SMALL_TALK = /^(?:it|all|that|this|thanks?|thank you|help|please|nothing|quiet one|busy (?:one|day)|crazy day|that's it|so|ok|hi|hello|hey|day|one|my day|today|tomorrow|tonight)?$/i;

/** One thing on its way to becoming a row of the day. */
type Draft = { piece: Piece; title: string; doer: Person; child: Person | undefined; others: Person[]; kind: Kind | null; minutes: number | null };

/** Plain words into a day, by rules only: "9 standup, 11 dentist, pick up Leo at 3". Never throws, and never hides a guess. */
export function read(text: string, { minute, day: about }: { minute: Minute; day?: Day }): Reading {
  const source = text.slice(0, MOST), low = flat(source);
  const people = new People(about, source);
  const unsure: Reading["unsure"] = [], pieces: Reading["pieces"] = [];

  const all = goesOn(low, clauses(low).flatMap((c) => splitWrong(low, c)));
  const wrong = all.filter((c) => soundsWrong(inside(low, c)));
  const drafts: Draft[] = [];
  for (const piece of piecesIn(low, all.filter((c) => !wrong.includes(c)))) {
    const draft = draftOf(piece, source, low, people, drafts[drafts.length - 1]);
    if (draft === null) {
      const said = inside(source, piece);
      if (!SMALL_TALK.test(said.trim())) unsure.push({ ...at(piece), kind: "left out", says: `I did not understand "${said}".` });
    } else drafts.push(draft);
  }

  const start = about?.minute ?? minute;
  const travel = about?.travel ?? TRAVEL;
  const things = timed(drafts, start, travel, about?.things ?? [], people, pieces, unsure);
  let day: Day = { ...(about ?? { minute, travel, wrong: null, blocks: [] }), people: people.all, things: [...(about?.things ?? []), ...things] };

  let shock: Shock | null = null;
  if (wrong.length) {
    const trouble = wrongWith(day, wrong.map((c) => inside(source, c)), people);
    for (const [i, c] of wrong.entries()) {
      if (trouble.missed.includes(i)) unsure.push({ ...at(c), kind: "left out", says: `I did not understand what "${inside(source, c)}" does to your day.` });
      else pieces.push({ ...at(c), thing: null, guessed: [] });
    }
    for (const g of trouble.guessed) unsure.push({ ...at(wrong[g.clause]!), kind: "guessed", says: g.says });
    if (trouble.missed.length < wrong.length) shock = trouble.shock;
    day = { ...day, people: people.all };
  }
  if (text.length > MOST) unsure.push({ from: MOST, to: text.length, kind: "left out", says: "That is a lot of text. I stopped reading here." });
  return { day, shock, pieces: pieces.sort(inOrder), unsure: unsure.sort(inOrder) };
}

const at = ({ from, to }: Span): Span => ({ from, to });
const inOrder = (a: Span, b: Span) => a.from - b.from;

/** "Dinner at 7 and my car won't start" is a thing and a trouble. "Leo has a fever and school wants him" is two troubles. */
function splitWrong(low: string, span: Span): Span[] {
  if (!soundsWrong(inside(low, span))) return [span];
  for (const m of inside(low, span).matchAll(/\s(?:and|so)\s/g)) {
    const here = span.from + m.index;
    const left = { from: span.from, to: here }, right = { from: here + m[0].length, to: span.to };
    if (soundsWrong(inside(low, right))) return [...splitWrong(low, left), right];
  }
  return [span];
}

/** "The plumber is late, he comes at 2" is one trouble in two breaths. */
function goesOn(low: string, all: Span[]): Span[] {
  const found: Span[] = [];
  for (const c of all) {
    const last = found[found.length - 1];
    if (last && soundsWrong(inside(low, last)) && /^(?:(?:and|so|but) )?(?:he|she|it|they)(?:'s|'ll|'re| will| is| are)? (?:only |now )?(?:be |here |there |back |come|comes|coming|arriv|start|begin|land|leav|ready|at|open)\S*.*\d/.test(inside(low, c))) found[found.length - 1] = { from: last.from, to: c.to };
    else found.push(c);
  }
  return found;
}

function draftOf(piece: Piece, source: string, low: string, people: People, last: Draft | undefined): Draft | null {
  let said = inside(source, piece);
  const lengths = [...lengthsIn(low, piece)].filter((l) => !piece.time || l.to <= piece.time.from || l.from >= piece.time.to);
  const gone: Span[] = [...(piece.time ? [piece.time] : []), ...lengths].sort(inOrder).reverse();
  for (const g of gone) said = `${said.slice(0, Math.max(0, g.from - piece.from))} ${said.slice(Math.max(0, g.to - piece.from))}`;

  const side = kindOf(said)?.job ? "work" : "home";
  const met = people.in(said, side);
  const named = titleOf(said, people);
  if (!named) return null;
  const others = [...new Set([...met, ...people.in(named.title, side)])];
  let { title } = named;
  // "Two meetings, one at 10 and one at 3."
  title = title.replace(/^(?:two|three|four|\d) (\w+?)s,? one$/i, (_, one: string) => upper(one));
  if (/^(?:one|other|other one|another|another one|second|second one)$/i.test(title) && last) title = last.title;

  const kind = kindOf(title);
  const isTrip = isLift(title) || /^walk\b/i.test(title);
  if (isTrip && /\b(?:them|him|her)\b/i.test(title)) {
    const child = [...people.all].reverse().find((p) => p.role === "child");
    if (child) { title = title.replace(/\b(?:them|him|her)\b/i, child.name.replace(/^The |^Your /, (own) => own.toLowerCase())); others.push(child); }
  }
  // Whoever has to be brought somewhere is a child, unless they arrive at a station.
  const isRide = !/\b(?:station|airport)\b/i.test(title) && isTrip;
  const everybody = others.map((p) => (isRide && p.role === "adult" && p !== named.doer ? (people.find(p.name, { child: true }) ?? p) : p));
  for (const p of people.all) if (p.role === "child" && !everybody.includes(p) && isTrip && title.toLowerCase().includes(p.name.toLowerCase())) everybody.push(p);

  // Dad comes along to the station. He is not what you pick up there.
  const along = isTrip ? / with (\S+)$/i.exec(title) : null;
  if (along && everybody.length > 1 && everybody.some((p) => p.role === "adult" && p.name.toLowerCase() === along[1]!.toLowerCase())) title = title.slice(0, along.index);

  const known = kind !== null || piece.time !== null || lengths.length > 0 || placeOf(title, undefined, undefined).place !== "other" || doThing({ title }) !== null || everybody.length > 0;
  if (!known || SMALL_TALK.test(title)) return null;
  return { piece, title, doer: named.doer, child: everybody.find((p) => p.role === "child"), others: everybody.filter((p) => p !== named.doer), kind, minutes: lengths[0]?.minutes ?? null };
}

const LET_GO = /^\s*(?:and )?(?:then|after that|afterwards|followed by)\b/;

/** Give every draft its time. What has none is left out and says so. */
function timed(drafts: Draft[], now: Minute, travel: Minute, before: readonly Thing[], people: People, pieces: Reading["pieces"], unsure: Reading["unsure"]): Thing[] {
  const usual = (d: Draft) => d.minutes ?? (d.child && /^(?:pick|collect|fetch|drop|get|bring)\b/i.test(d.title) ? 15 : (d.kind?.minutes ?? 60));
  // Whoever writes 14:20 also means the morning when they write 9:15.
  const is24 = drafts.some(({ piece: { time } }) => time && [time.start, time.end].some((c) => c?.digital && c.sure && (c.minute >= 13 * 60 || c.minute < 60)));
  const sure = <T extends { digital: boolean; sure: boolean } | null>(c: T): T => (c && is24 && c.digital ? { ...c, sure: true } : c);
  const isTimed = (d: Draft) => d.piece.time !== null && d.piece.time.role !== "after";
  const settled = settle(drafts.filter(isTimed).map((d) => ({ time: { ...d.piece.time!, start: sure(d.piece.time!.start), end: sure(d.piece.time!.end) }, kind: d.kind, part: d.piece.part, minutes: usual(d) })), now);

  type Row = { draft: Draft; thing: Thing; guessed: Guessed[] };
  const rows: Row[] = [];
  let n = 0;
  for (const draft of drafts) {
    const { piece, title, kind } = draft, name = nameThing({ title }), last = rows[rows.length - 1];
    const guessed: Guessed[] = [];
    let start: number, end: number;
    if (isTimed(draft)) {
      const found = settled[n++]!, role = piece.time!.role;
      // "At the office by 9" starts at 9. "Cook dinner by 7" is done at 7.
      const isDone = role === "until" || (role === "by" && doThing({ title }) !== null);
      if (isDone) {
        end = found.start;
        const from = role === "until" ? Math.max(now, last && last.thing.end < end ? last.thing.end : Math.min(NINE, end - usual(draft))) : end - usual(draft);
        start = draft.minutes ? end - draft.minutes : from;
        guessed.push("start");
      } else {
        start = found.start;
        end = found.end ?? start + usual(draft);
        if (!found.end && !draft.minutes) guessed.push("end");
      }
      if (found.other !== null) {
        guessed.push("half");
        unsure.push({ ...at(piece), kind: "guessed", says: `Is ${name} at ${clock(found.start)} or ${clock(found.other)}? I took ${clock(found.start)}.` });
      }
    } else if (last && !last.guessed.includes("end") && LET_GO.test(piece.said) && kind && last.thing.end >= kind.hours[0] && last.thing.end <= kind.hours[1]) {
      start = last.thing.end;
      end = start + usual(draft);
      guessed.push("start", "end");
      unsure.push({ ...at(piece), kind: "guessed", says: `You gave no time for ${name}. I put it at ${clock(start)}, right after ${nameThing(last.thing)}.` });
    } else {
      unsure.push({ ...at(piece), kind: "left out", says: doThing({ title }) ? `What time do you want to ${doThing({ title })}?` : `What time ${agree({ title }, "is")} ${name}?` });
      continue;
    }

    const { place, where } = placeOf(title, draft.child, last?.thing);
    const desk = deskOf(title);
    const others = [...draft.others, ...(desk && draft.doer.role === "you" ? [people.desk(desk, "home")] : [])];
    const thing: Thing = {
      key: keyOf(title, [...before, ...rows.map((r) => r.thing)]), title, place, where, start, end: Math.max(end, start + 5), doer: draft.doer.key, with: [...new Set(others.map((p) => p.key))],
      weight: kind === null && (draft.child || isLift(title)) && draft.others.length ? 2 : (kind?.weight ?? 1), firm: firmOf(title, place, others), light: kind?.light ?? false, state: "on", stuck: null,
    };
    rows.push({ draft, thing, guessed });
  }
  // What today is about: when nothing stands out by itself, the longest of what matters.
  if (rows.length && ![...before, ...rows.map((r) => r.thing)].some((t) => t.weight === 3)) {
    const [big] = rows.filter((r) => r.thing.weight === 2 && !isLift(r.thing.title)).sort((a, b) => b.thing.end - b.thing.start - (a.thing.end - a.thing.start));
    if (big) big.thing.weight = 3;
  }
  for (const { draft, thing, guessed } of rows) pieces.push({ ...at(draft.piece), thing: thing.key, guessed });
  return fitted(rows.map((r) => ({ thing: r.thing, isGuess: r.guessed.includes("end") })), before, travel);
}

/** A length nobody said must not break the day. It ends in time for the next thing. */
function fitted(rows: { thing: Thing; isGuess: boolean }[], before: readonly Thing[], travel: Minute): Thing[] {
  const all = [...before, ...rows.map((r) => r.thing)];
  return rows.map(({ thing, isGuess }) => {
    if (!isGuess || thing.light) return thing;
    const next = all.filter((t) => t !== thing && t.state === "on" && !t.light && t.start > thing.start && t.doer === thing.doer).sort((a, b) => a.start - b.start)[0];
    if (!next) return thing;
    const latest = next.start - travelBetween({ travel }, thing, next);
    return { ...thing, end: Math.min(thing.end, Math.max(latest, thing.start + 15)) };
  });
}

function keyOf(title: string, taken: readonly Thing[]): string {
  const base = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "thing";
  let key = base;
  for (let n = 2; taken.some((t) => t.key === key); n++) key = `${base}-${n}`;
  return key;
}
