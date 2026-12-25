import { measure } from "../measure.ts";
import type { Measure } from "../measure.ts";
import { cameFrom, originOf } from "../parts.ts";
import { troubles } from "../problems.ts";
import type { Trouble } from "../problems.ts";
import { BROKEN, TEMPERS } from "../tempers.ts";
import type { Temper } from "../tempers.ts";
import type { Day, Thing } from "../types.ts";
import { options, put, without } from "./options.ts";
import { rescue } from "./rescue.ts";

/** One way the day could go. */
export type Idea = { id: string; day: Day; troubles: Trouble[]; measure: Measure };

/** How many half-made days stay in the race for every temper. */
const KEEP = 4;
const DEEPEST = 14;
const POLISH = 5;
/** What fixing one more problem costs, about. A half-made day must not look better than a finished one. */
const STILL_BROKEN = 7;

const idOf = (day: Day) => day.things.map((t) => `${originOf(t.key)},${t.state},${t.start},${t.end},${t.doer},${t.where},${t.with.length}`).sort().join("|");
const hunch = (temper: Temper, m: Measure) => temper.weigh(m) - m.problems * (BROKEN - STILL_BROKEN);

/** Every finished day the search came across. When there is none, the unfinished days with the fewest problems. */
export function search(before: Day): Idea[] {
  const seen = new Set<string>();
  const done = new Map<string, Idea>();
  const unfinished: Idea[] = [];
  const look = (day: Day): Idea | null => {
    const id = idOf(day);
    if (seen.has(id)) return null;
    seen.add(id);
    const found = troubles(day, before);
    const idea = { id, day, troubles: found, measure: measure(before, day, found) };
    if (found.length) unfinished.push(idea);
    else done.set(id, idea);
    return idea;
  };

  // Fix the first problem in every sensible way, keep the best few for every temper, and go on with those.
  let level = [look(before)!];
  for (let depth = 0; depth < DEEPEST && level.length; depth++) {
    const next: Idea[] = [];
    for (const { day, troubles: [first] } of level) {
      for (const thing of first?.things ?? []) {
        for (const rows of options(day, thing, cameFrom(before, thing))) {
          const idea = look(put(day, thing, rows));
          if (idea) next.push(idea);
        }
      }
    }
    level = [...new Set(TEMPERS.flatMap((t) => best(next, (i) => hunch(t, i.measure), KEEP)))].filter((i) => i.troubles.length);
  }

  // Nothing sensible works. Try everything, sensible or not.
  if (!done.size) {
    const saved = rescue(before);
    if (saved) look(saved);
  }

  // A good day can still get better: look at every thing once more, also the ones that were never broken.
  for (const temper of TEMPERS) {
    let [idea] = best([...done.values()], (i) => temper.weigh(i.measure), 1);
    for (let round = 0; idea && round < POLISH; round++) {
      const near: Idea[] = [];
      for (const was of before.things) {
        if (was.end <= before.minute) continue;
        const cleared = { ...without(idea.day, (t) => t.key !== was.key && cameFrom(before, t) === was) };
        const base = { ...cleared, things: cleared.things.map((t) => (t.key === was.key ? was : t)) };
        for (const rows of [[was], ...options(base, was)]) {
          const other = look(put(base, was, rows));
          if (other && !other.troubles.length) near.push(other);
        }
      }
      const [better] = best(near, (i) => temper.weigh(i.measure), 1);
      if (!better || temper.weigh(better.measure) >= temper.weigh(idea.measure)) break;
      idea = better;
    }
  }
  if (done.size) return [...done.values()];
  const fewest = Math.min(...unfinished.map((i) => i.troubles.length));
  return unfinished.filter((i) => i.troubles.length === fewest);
}

/** The lowest few, without sorting all of them. The first found wins a draw, so the same day always gives the same plan. */
function best<T>(all: T[], score: (t: T) => number, count: number): T[] {
  const top: { item: T; score: number }[] = [];
  for (const item of all) {
    const value = score(item);
    if (top.length === count && value >= top[count - 1]!.score) continue;
    const at = top.findIndex((t) => value < t.score);
    top.splice(at < 0 ? top.length : at, 0, { item, score: value });
    if (top.length > count) top.pop();
  }
  return top.map((t) => t.item);
}
