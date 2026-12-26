import type { Thing } from "../src/index.ts";
import { slowProblems } from "../test/slow.ts";
import type { MadeUp } from "./day.ts";
import {
  firmOf,
  needed,
  notThereYet,
  otherPlaces,
  isLater,
  SHORTEST_TURN,
  truthOf,
  whyNotAt,
  whyNotBy,
} from "./referee.ts";

const STEP = 5,
  QUARTER = 15;
type Span = { was: Thing; start: number; end: number };

/**
 * Proves that no plan can save a day, or returns null when there is no proof.
 * A plan that works also works in every short moment of it. So it is enough to find up to three things that have to happen today,
 * and a moment in each of them, that nobody can take on together: whoever does it, wherever it can be, and also when many people take turns.
 * It asks the referee what is allowed, and never the planner.
 */
export function noWay(made: MadeUp): Thing[] | null {
  const { day } = made,
    seen = new Map<string, boolean>();
  const must = day.things.filter((t) => t.state === "on" && firmOf(made, t, "today") && t.end > day.minute);
  const works = (moments: Thing[]) => {
    const id = moments.map((m) => `${m.key} ${m.start} ${m.doer} ${m.where} ${m.stuck}`).join("|");
    if (!seen.has(id)) seen.set(id, !slowProblems({ ...day, things: moments }).size);
    return seen.get(id)!;
  };
  /** Every way that a moment works by itself. Too short for two turns: then one person does all of it. */
  const ways = (span: Span, start: number, end = start + STEP): Thing[] => {
    const { was } = span,
      at = { start, end };
    const doers = day.people.filter((p) => p.role !== "child" && !whyNotBy(made, was, p, start));
    const places = [
      { place: was.place, where: was.where, stuck: isLater(was, span.start, span.end) ? null : was.stuck },
      ...otherPlaces(made, was).map((p) => ({ ...p, stuck: null })),
    ];
    const others = needed(made, was);
    return doers
      .flatMap((p) =>
        places.map((place) => ({
          ...was,
          ...at,
          ...place,
          doer: p.key,
          with: others.filter((o) => o !== p.key),
        })),
      )
      .filter((m) => !notThereYet(made, m) && works([m]));
  };
  const momentsOf = (span: Span) => {
    if (span.end - span.start < 2 * SHORTEST_TURN) return [ways(span, span.start, span.end)];
    const starts = [span.end - STEP];
    for (let m = span.start; m < span.end - STEP; m += QUARTER) starts.push(m);
    return starts.map((start) => ways(span, start));
  };
  /** True when these spans have a moment each that can't all happen. */
  const clash = (spans: Span[]) => {
    const moments = spans.map(momentsOf);
    if (moments.some((m) => m.some((all) => !all.length))) return true;
    const isNear = (a: Thing, b: Thing) => a.start - b.end < day.travel && b.start - a.end < day.travel;
    const from = (i: number, picked: Thing[][]): boolean => {
      if (i === moments.length) return !fit(picked, []);
      return moments[i]!.some(
        (all) => picked.every((p) => isNear(p[0]!, all[0]!)) && from(i + 1, [...picked, all]),
      );
    };
    const fit = ([first, ...rest]: Thing[][], done: Thing[]): boolean =>
      !first || first.some((m) => done.every((d) => works([d, m])) && fit(rest, [...done, m]));
    return spans.length > 1 && from(0, []);
  };
  const all = must.map((was) => spansOf(made, was));
  const together = (things: number[]) => {
    const mixes = things.reduce<Span[][]>(
      (so, i) => so.flatMap((mix) => all[i]!.map((span) => [...mix, span])),
      [[]],
    );
    return mixes.every(clash);
  };
  for (let size = 1; size <= 3; size++)
    for (const some of groups(must.length, size)) if (together(some)) return some.map((i) => must[i]!);
  return null;
}

/** When a thing can be, as short as it can be: a longer one is only harder to fit. */
function spansOf(made: MadeUp, was: Thing): Span[] {
  const whole = was.end - was.start,
    { least, open } = truthOf(made, was),
    found: Span[] = [];
  const add = (start: number, end: number) => {
    if (!whyNotAt(made, was, start, end)) found.push({ was, start, end });
  };
  const isFixed = firmOf(made, was, "time");
  if (isFixed) add(was.start, was.end);
  else add(was.start, was.start + Math.min(least, whole));
  const length = isFixed ? whole : Math.min(least, whole);
  for (let start = Math.max(0, Math.ceil(made.day.minute / STEP) * STEP); start < 24 * 60; start += STEP) {
    // Closed is only closed there. Online and at home it can still happen, so the hours count only when it can be nowhere else.
    const isOpen = start >= open[0] && start + length <= open[1];
    if (start !== was.start && (isOpen || otherPlaces(made, was).length)) add(start, start + length);
  }
  return found;
}

function* groups(of: number, size: number, from = 0): Generator<number[]> {
  if (!size) yield [];
  else for (let i = from; i < of; i++) for (const rest of groups(of, size - 1, i + 1)) yield [i, ...rest];
}
