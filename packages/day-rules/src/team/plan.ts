// Eight ways out for a whole team. The checker, the levers and what can be done about one thing are those of a single day.
// Only what counts as a good day is different: here it is about who ends up with how much.
import { cameFrom } from "../parts.ts";
import { apart, endings } from "../plan/apart.ts";
import { options, put } from "../plan/options.ts";
import { replay } from "../plan/pulls.ts";
import type { Plan } from "../plan/pulls.ts";
import { idOf, variants } from "../plan/search.ts";
import { troubles } from "../problems.ts";
import type { Trouble } from "../problems.ts";
import type { Day } from "../types.ts";
import { isAway, teamMeasure } from "./load.ts";
import type { TeamMeasure } from "./load.ts";
import { TEAM_TEMPERS } from "./ways.ts";
import type { TeamTemper, TeamWay } from "./ways.ts";

type Idea = { id: string; day: Day; troubles: Trouble[]; measure: TeamMeasure };
/** Half-made days that stay in the race for every way, how deep they go, and how often a finished one is looked at again. */
const KEEP = 3,
  DEEPEST = 12,
  POLISH = 3;
/** About what mending one more problem costs, so that a half-made day does not look better than a finished one. */
const STILL_BROKEN = 990;

const made = new WeakMap<Day, Map<TeamWay, Plan>>();
/** Mend the day of a team in one of the eight ways. The same day always gives the same plan. */
export function teamPlan(day: Day, way: TeamWay): Plan {
  let plans = made.get(day);
  if (!plans) made.set(day, (plans = eight(day)));
  return plans.get(way)!;
}

/** The keys of what does not work as it stands. */
export const brokenIn = (day: Day): Set<string> =>
  new Set(troubles(day, day).flatMap(({ things }) => things.map(({ key }) => key)));

function eight(before: Day): Map<TeamWay, Plan> {
  const nothing: Plan = { pulls: [], day: before };
  const ideas = troubles(before, before).length ? search(before) : [];
  const taken: string[][] = [];
  return new Map(
    TEAM_TEMPERS.map((temper) => {
      // A plan that can't be what it is called gives the closest there is. Being unlike the others is no help then: it would
      // ask three people where two will do.
      const canBe = ideas.some(({ measure }) => temper.keeps(measure));
      const unlike = (ends: string[]) =>
        canBe ? taken.reduce((sum, one) => sum + apart(ends, one, false), 0) : 0;
      const left = [...ideas].map((idea) => {
        const ends = endings(before, idea.day);
        return {
          idea,
          ends,
          cost: temper.weigh(idea.measure) + unlike(ends),
        };
      });
      left.sort((a, b) => a.cost - b.cost);
      // The levers have the last word: a day they can't reach is no plan.
      for (const { idea, ends } of left) {
        const plan = replay(before, idea.day);
        if (!plan || troubles(plan.day, before).length) continue;
        taken.push(ends);
        return [temper.key, plan];
      }
      return [temper.key, nothing];
    }),
  );
}

function search(before: Day): Idea[] {
  const done = new Map<string, Idea>(),
    seen = new Set<string>(),
    broken = brokenIn(before);
  const look = (day: Day): Idea | null => {
    const id = idOf(day);
    if (seen.has(id)) return null;
    seen.add(id);
    // Whoever is out gets nothing to do, at any hour.
    if (
      day.things.some(
        (one) => !before.things.includes(one) && one.state === "on" && one.doer && isAway(day, one.doer),
      )
    )
      return null;
    const found = troubles(day, before);
    const idea = { id, day, troubles: found, measure: teamMeasure(before, day, found.length, broken) };
    if (!found.length) done.set(id, idea);
    return idea;
  };
  let level = [look(before)!];
  for (let depth = 0; depth < DEEPEST && level.length; depth++) {
    const next: Idea[] = [];
    for (const {
      day,
      troubles: [first],
    } of level)
      for (const { key } of first?.things ?? []) {
        const thing = day.things.find((one) => one.key === key)!;
        for (const rows of options(day, thing, cameFrom(before, thing))) {
          const idea = look(put(day, thing, rows));
          if (idea) next.push(idea);
        }
      }
    level = [
      ...new Set(TEAM_TEMPERS.flatMap((temper) => best(next, (one) => hunch(temper, one.measure), KEEP))),
    ].filter((one) => one.troubles.length);
  }
  for (const temper of TEAM_TEMPERS) {
    let [idea] = best([...done.values()], (one) => temper.weigh(one.measure), 1);
    for (let round = 0; idea && round < POLISH; round++) {
      const near: Idea[] = [];
      for (const day of variants(before, idea.day)) {
        const other = look(day);
        if (other && !other.troubles.length) near.push(other);
      }
      const [better] = best(near, (one) => temper.weigh(one.measure), 1);
      if (!better || temper.weigh(better.measure) >= temper.weigh(idea.measure)) break;
      idea = better;
    }
  }
  return [...done.values()];
}
const hunch = (temper: TeamTemper, m: TeamMeasure) => temper.weigh(m) - m.problems * STILL_BROKEN;

const best = <T>(all: T[], score: (one: T) => number, count: number): T[] =>
  all
    .map((one) => ({ one, score: score(one) }))
    .sort((a, b) => a.score - b.score)
    .slice(0, count)
    .map(({ one }) => one);
