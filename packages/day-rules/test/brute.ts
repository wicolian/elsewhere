import { LeverError } from "../src/index.ts";
import type { Day, LeverName, Thing } from "../src/index.ts";
import { ACTS } from "../src/levers.ts";
import { troubles } from "../src/problems.ts";

// Most pulls are refused here, hundreds of thousands of them. Writing down where each came from takes longer than the pull.
Error.stackTraceLimit = 0;

/** Everything the levers can turn one thing into, with times on a grid. Four levers deep reaches every mix of time, person and place. */
function outcomes(day: Day, thing: Thing, step: number): Thing[][] {
  const own = new Set(day.things.filter((t) => t !== thing).map((t) => t.key));
  const rows = (d: Day) => d.things.filter((t) => !own.has(t.key));
  const found = new Map([[JSON.stringify(rows(day)), day]]);
  let edge = [day];
  for (let depth = 0; depth < 4; depth++) {
    const next: Day[] = [];
    for (const from of edge) {
      for (const row of rows(from)) {
        for (const [name, args] of everyPull(from, row, step)) {
          try {
            const after = ACTS[name].act(from, args as never);
            const id = JSON.stringify(rows(after));
            if (!found.has(id)) { found.set(id, after); next.push(after); }
          } catch (error) {
            if (!(error instanceof LeverError)) throw error;
          }
        }
      }
    }
    edge = next;
  }
  return [...found.values()].map(rows);
}

function* everyPull(day: Day, row: Thing, step: number): Generator<[LeverName, Record<string, unknown>]> {
  const thing = row.key;
  // "Later" is left out: for the rest of the day it is the same as "drop".
  for (const name of ["drop", "restore", "goOnline", "atHome"] as const) yield [name, { thing }];
  const adults = day.people.filter((p) => p.role === "adult" || p.role === "you").map((p) => p.key);
  for (const to of adults) yield ["hand", { thing, to }];
  for (let at = Math.max(day.minute, 7 * 60); at < 900; at += step) {
    yield ["move", { thing, start: at }];
    if (at > row.start && at < row.end) for (const to of adults) yield ["split", { thing, at, to }];
  }
  // The shortest it can be is the easiest to fit.
  yield ["shorten", { thing, minutes: 10 }];
}

/** A day without problems, or null. Tries every mix of outcomes, and stops a mix as soon as what it has already clashes. */
export function anyDayThatWorks(day: Day, step: number): Day | null {
  const choices = day.things.map((t) => outcomes(day, t, step).filter((rows) => !troubles({ ...day, things: rows }).length));
  choices.sort((a, b) => a.length - b.length);
  const from = (i: number, things: Thing[]): Day | null => {
    // One hand-over at a time looks fine, but in the end your dad gives your pitch. Only the day before knows that.
    if (i === choices.length) return troubles({ ...day, things }, day).length ? null : { ...day, things };
    for (const rows of choices[i]!) {
      const more = [...things, ...rows];
      const found = troubles({ ...day, things: more }).length ? null : from(i + 1, more);
      if (found) return found;
    }
    return null;
  };
  return from(0, []);
}
