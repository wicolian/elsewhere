import { cameFrom } from "../parts.ts";
import { troubles } from "../problems.ts";
import { TEMPERS } from "../tempers.ts";
import type { TemperKey } from "../tempers.ts";
import { considerate } from "../their-day.ts";
import type { Day } from "../types.ts";
import { replay } from "./pulls.ts";
import type { Plan } from "./pulls.ts";
import { givenUp, rescue } from "./rescue.ts";
import { search } from "./search.ts";

const ROUNDS = 3;
/** With fewer things than this there may not be eight sensible ways to go. */
const SHORT_DAY = 6;

/** The eight plans for a day are made together, because each has to differ from the others. A day never changes, so keep them. */
const made = new WeakMap<Day, Map<TemperKey, Plan>>();

/** Fix the day the way this temper would. No model, no luck: the same day always gives the same plan. */
export function plan(day: Day, temper: TemperKey): Plan {
  let plans = made.get(day);
  if (!plans) made.set(day, (plans = eight(day)));
  return plans.get(temper)!;
}

type Choice = { plan: Plan; ends: string[]; costs: number[] };

function eight(before: Day): Map<TemperKey, Plan> {
  // On their own day people are only asked when nothing else works.
  const kind = search(considerate(before));
  let ideas = (kind.some((idea) => !idea.measure.problems) || considerate(before) === before ? kind : search(before)).map((idea) => ({ day: idea.day, problems: idea.measure.problems, ends: endings(before, idea.day), costs: TEMPERS.map((t) => t.weigh(idea.measure)) }));
  const picks: Choice[] = [];
  // When nothing broke, "nothing changes" is the best plan, and more than one of them may say so.
  const isFine = !troubles(before).length;
  // Everybody picks in turn, away from what the others have. Then everybody may think again, now that all eight are known.
  for (let round = 0; round < ROUNDS; round++) {
    for (const i of TEMPERS.keys()) {
      const others = isFine ? [] : picks.filter((_, j) => j !== i).map((p) => p.ends);
      while (ideas.length) {
        const idea = cheapest(ideas, i, others);
        const plan = replay(before, idea.day);
        // The levers have the last word, also on whether it still works when they made it.
        if (plan && troubles(plan.day, before).length <= idea.problems) { picks[i] = { ...idea, plan }; break; }
        ideas = ideas.filter((other) => other !== idea);
      }
    }
  }
  // The levers could not reach any of these ideas. What the last resort finds, they can.
  const saved = picks.length ? null : (rescue(before) ?? rescue(before, givenUp(before)));
  const last = (saved && replay(before, saved)) ?? { pulls: [], day: before };
  return new Map(TEMPERS.map((t, i) => [t.key, picks[i]?.plan ?? last]));
}

function cheapest<T extends { ends: string[]; costs: number[] }>(ideas: T[], temper: number, others: string[][]): T {
  let lowest = Infinity;
  let found = ideas[0]!;
  for (const idea of ideas) {
    let cost = idea.costs[temper]!;
    // On a short day two people may well want the same, and that is better than a silly change to look different.
    if (idea.ends.length < SHORT_DAY) {
      const close = others.map((ends) => tooClose(idea.ends, ends)), most = Math.max(0, ...close);
      cost += most + (close.reduce((sum, c) => sum + c, 0) - most) / 3;
    }
    else for (const ends of others) if (cost < lowest) cost += tooClose(idea.ends, ends);
    if (cost < lowest) [found, lowest] = [idea, cost];
  }
  return found;
}

/** How each thing of the day ends up, in the order of the day before. */
function endings(before: Day, after: Day): string[] {
  return before.things.map((was) =>
    after.things
      .filter((t) => cameFrom(before, t) === was)
      .map((t) => (t.state === "on" ? `${t.start} ${t.doer} ${t.where}` : "not today")).sort().join());
}

/** What it costs a plan to look like one that another temper already has. A short day has only so many ways to go, so there it costs less. */
function tooClose(a: string[], b: string[]): number {
  let differ = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) differ++;
  return [a.length < SHORT_DAY ? 2 + 4 ** (a.length - 4) : 500, a.length < SHORT_DAY ? 2 * Math.max(1, a.length - 3) : 20, 1.5][differ] ?? 0;
}
