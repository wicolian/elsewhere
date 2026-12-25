import { cameFrom } from "../parts.ts";
import { TEMPERS } from "../tempers.ts";
import type { TemperKey } from "../tempers.ts";
import type { Day } from "../types.ts";
import { replay } from "./pulls.ts";
import type { Plan } from "./pulls.ts";
import { rescue } from "./rescue.ts";
import { search } from "./search.ts";

const ROUNDS = 3;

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
  let ideas = search(before).map((idea) => ({ day: idea.day, ends: endings(before, idea.day), costs: TEMPERS.map((t) => t.weigh(idea.measure)) }));
  const picks: Choice[] = [];
  // Everybody picks in turn, away from what the others have. Then everybody may think again, now that all eight are known.
  for (let round = 0; round < ROUNDS; round++) {
    for (const i of TEMPERS.keys()) {
      const others = picks.filter((_, j) => j !== i).map((p) => p.ends);
      while (ideas.length) {
        const idea = cheapest(ideas, i, others);
        const plan = replay(before, idea.day);
        if (plan) { picks[i] = { ...idea, plan }; break; }
        ideas = ideas.filter((other) => other !== idea);
      }
    }
  }
  const saved = picks.length ? null : rescue(before);
  const last = (saved && replay(before, saved)) ?? { pulls: [], day: before };
  return new Map(TEMPERS.map((t, i) => [t.key, picks[i]?.plan ?? last]));
}

function cheapest<T extends { ends: string[]; costs: number[] }>(ideas: T[], temper: number, others: string[][]): T {
  let lowest = Infinity;
  let found = ideas[0]!;
  for (const idea of ideas) {
    let cost = idea.costs[temper]!;
    for (const ends of others) if (cost < lowest) cost += tooClose(idea.ends, ends);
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

/** What it costs a plan to look like one that another temper already has. */
function tooClose(a: string[], b: string[]): number {
  let differ = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) differ++;
  return [500, 8, 1.5][differ] ?? 0;
}
