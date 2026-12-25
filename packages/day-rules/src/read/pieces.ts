import { kindOf } from "../kinds.ts";
import { isAction } from "../words.ts";
import type { PartOfDay } from "./halves.ts";
import { findAll, inside, trim } from "./text.ts";
import type { Span } from "./text.ts";
import { isOnlyTimes, timesIn } from "./times.ts";
import type { Time } from "./times.ts";

/** One stretch of text about one thing. */
export type Piece = Span & { said: string; time: Time | null; part: PartOfDay | null };

const BREAK = /\n+|;|(?<!\b[ap]\.m)[.!?]+(?=\s|$)|,(?!\d{3}\b)|\s[/|+]\s|\s-\s(?=\D)|[•·]|\bbut\b|\bbecause\b/g;
const HEADER = /^\s*(?:(?:in the|this|tomorrow|today)\s+)?(?<part>morning|afternoon|evening|night)\s*[:\-]/;
const THEN = /\b(?:and then|and after that|after that|afterwards|then|followed by)\b/g;
const AND = /\b(?:and|plus|also)\b/g;
const GOES_ON = /^(?:with|w\/|at|in|near|on|for)\s/;

/** Cut at everything that ends a thought: a comma, a full stop, a new line. */
export function clauses(text: string): Span[] {
  const found: Span[] = [];
  let from = 0;
  for (const m of findAll(text, BREAK)) {
    // "9:00 - standup" is one thing.
    if (/^\s-\s$/.test(m[0]) && isOnlyTimes(text, { from, to: m.from }, timesIn(text, { from, to: m.from }))) continue;
    found.push(trim(text, { from, to: m.from }));
    from = m.to;
  }
  return [...found, trim(text, { from, to: text.length })].filter((c) => c.to > c.from);
}

/** One piece for each thing, each with its own time. */
export function piecesIn(text: string, clause: readonly Span[]): Piece[] {
  let part: PartOfDay | null = null;
  const pieces: Piece[] = [];
  for (let span of clause) {
    const header = HEADER.exec(inside(text, span));
    if (header) {
      part = header.groups!.part === "night" ? "evening" : (header.groups!.part as PartOfDay);
      span = trim(text, { from: span.from + header[0].length, to: span.to });
      if (span.from >= span.to) continue;
    }
    const times = timesIn(text, span);
    for (const cut of cuts(text, span, times)) {
      const own = times.filter((t) => t.from >= cut.from && t.to <= cut.to);
      add(text, pieces, { ...cut, said: inside(text, cut), time: own[0] ?? null, part: partIn(inside(text, cut)) ?? part });
    }
  }
  return pieces.filter((p) => p.to > p.from);
}

const partIn = (said: string): PartOfDay | null =>
  /\b(?:this|in the|tomorrow|early|first thing in the)?\s?morning\b|\bearly\b/.test(said) ? "morning" : /\bafternoon\b/.test(said) ? "afternoon" : /\btonight\b|\bevening\b(?!')|\bat night\b/.test(said) && !/\bparents'? evening\b/.test(said) ? "evening" : null;

const looksLikeAThing = (said: string) => kindOf(said) !== null || isAction(said.replace(/^(?:i )?(?:need|have|want|got) to /, ""));

function cuts(text: string, span: Span, times: Time[]): Span[] {
  const at: number[] = [];
  const connector = (from: number, to: number) => [...findAll(text, THEN, { from, to })].at(-1) ?? [...findAll(text, AND, { from, to })].at(-1);
  const timeFirst = times.length > 0 && isOnlyTimes(text, { from: span.from, to: times[0]!.to }, [times[0]!]);
  for (let i = 0; i + 1 < times.length; i++) {
    const [one, two] = [times[i]!, times[i + 1]!];
    at.push(connector(one.to, two.from)?.from ?? (timeFirst ? two.from : one.to));
  }
  // "Call mum at 6 and buy milk": the second one has no time, and is still a second thing.
  const first = times[0], last = times[times.length - 1];
  if (last) {
    const more = connector(last.to, span.to);
    if (more && looksLikeAThing(inside(text, { from: more.to, to: span.to }).trim())) at.push(more.from);
    const earlier = connector(span.from, first!.from);
    if (earlier && looksLikeAThing(inside(text, { from: span.from, to: earlier.from }).trim()) && looksLikeAThing(inside(text, { from: earlier.to, to: first!.from }).trim())) at.unshift(earlier.from);
  }
  return [span.from, ...at].map((from, i) => trim(text, { from, to: at[i] ?? span.to }));
}

/** "Dentist, 11" and "lunch at 1, with Sam" are one thing each. */
function add(text: string, pieces: Piece[], next: Piece): void {
  const last = pieces[pieces.length - 1];
  const words = inside(text, next);
  if (last && last.time === null && next.time && isOnlyTimes(text, next, [next.time])) {
    pieces[pieces.length - 1] = { ...last, to: next.to, time: next.time, part: next.part ?? last.part };
  } else if (last?.time && next.time === null && isOnlyTimes(text, last, [last.time])) {
    pieces[pieces.length - 1] = { ...last, to: next.to };
  } else if (last && next.time === null && GOES_ON.test(words) && !looksLikeAThing(words)) {
    pieces[pieces.length - 1] = { ...last, to: next.to };
  } else pieces.push(next);
}
