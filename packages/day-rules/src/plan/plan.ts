import { measure } from "../measure.ts";
import { isAhead, troubles } from "../problems.ts";
import { TEMPERS } from "../tempers.ts";
import type { Temper, TemperKey } from "../tempers.ts";
import { considerate } from "../their-day.ts";
import type { Day } from "../types.ts";
import { granted } from "../wishes/possible.ts";
import { needsDriving, wished } from "../wishes/wished.ts";
import { apart, endings, isAlike, looksAlike } from "./apart.ts";
import { trimmer } from "./needed.ts";
import type { Trim } from "./needed.ts";
import { follow, replay, withReturns } from "./pulls.ts";
import type { Plan } from "./pulls.ts";
import { messages, quietWays } from "./quieter.ts";
import { givenUp, rescue } from "./rescue.ts";
import { idOf, search, variants } from "./search.ts";
import type { Idea } from "./search.ts";

const ROUNDS = 3;
/** This many things and other people, and there are eight ways to go that are clearly different and hurt nobody. With fewer, some plans agree. */
const ROOM_FOR_EIGHT = 13;
const hasRoom = (day: Day) =>
  day.things.filter((t) => t.state === "on" && isAhead(day, t)).length +
    day.people.filter((p) => p.role !== "you").length >=
  ROOM_FOR_EIGHT;
/** What a lever costs that is only there to make a plan different. */
const NEEDLESS = 6;

/** The eight plans for a day are made together, because each has to differ from the others. A day never changes, so keep them. */
const made = new WeakMap<Day, Map<TemperKey, Plan>>();

/** Fix the day the way this temper would, and as they wished, as far as that goes. No model, no luck: the same day always gives the same plan. */
export function plan(day: Day, temper: TemperKey): Plan {
  let plans = made.get(day);
  if (!plans) made.set(day, (plans = day.wishes ? asTheyWish(day) : eight(day)));
  return plans.get(temper)!;
}

/** The eight plans for the day in which their wishes have come true, as levers for the day as it is. */
function asTheyWish(day: Day): Map<TemperKey, Plan> {
  const [asked] = granted(day) as [Day];
  if (asked === day) return eight(day);
  const plans = eight(asked);
  made.set(asked, plans);
  // Without the wishes there may be a plan where with them there is none.
  let plain: Map<TemperKey, Plan> | undefined;
  return new Map(
    [...plans].map(([temper, { pulls }]) => {
      const plan = withLifts(day, follow(day, withReturns(day, asked, pulls))),
        left = plan && troubles(plan.day, day).length;
      if (left === 0) return [temper, plan!];
      const other = (plain ??= eight(wished(day, []))).get(temper)!,
        again = follow(day, other.pulls);
      return [temper, again && (left === null || troubles(again.day, day).length < left) ? again : plan!];
    }),
  );
}

/** What was cancelled, or was somebody else's, is yours to get to now, and you'd rather not drive there. */
function withLifts(day: Day, plan: Plan | null): Plan | null {
  if (!plan || !day.wishes!.some(({ kind }) => kind === "drive")) return plan;
  const lifts = plan.day.things
    .filter((one) => needsDriving(plan.day, one))
    .map(({ key }) => ({ name: "ride" as const, args: { thing: key, to: "taxi" } }));
  return lifts.length ? (follow(day, [...plan.pulls, ...lifts]) ?? plan) : plan;
}

/** A way the day could go. Without a plan nobody has pulled the levers yet, so the cost is only what it looks like. */
type Choice = { id: string; day: Day; problems: number; ends: string[]; cost: number; plan?: Plan };

function eight(before: Day): Map<TemperKey, Plan> {
  // When nothing broke, "nothing changes" is the best plan, and all of them say so.
  if (!troubles(before, before).length) return forAll(() => ({ pulls: [], day: before }));
  // Whoever has their birthday, or is only in a call today, gets asked when nothing else works.
  let asking = considerate(before),
    ideas = search(asking);
  if (asking !== before && !ideas.some((idea) => !idea.measure.problems)) ideas = search((asking = before));
  const trim = trimmer(before);
  const picks =
    (hasRoom(before) && pick(before, asking, ideas, trim, true)) || pick(before, asking, ideas, trim, false);
  if (picks) return forAll((i) => picks[i]!.plan!);
  // The levers could not reach any of these ideas. What the last resort finds, they can.
  const saved = rescue(before) ?? rescue(before, givenUp(before));
  const last = (saved && replay(before, saved)) ?? { pulls: [], day: before };
  return forAll(() => last);
}
const forAll = (planOf: (i: number) => Plan) => new Map(TEMPERS.map((t, i) => [t.key, planOf(i)]));

/** One plan for every temper. With `isRoomy` they are all clearly different, and it returns null when that can't be. Without, no plan holds a change that it does not need. */
function pick(before: Day, asking: Day, ideas: Idea[], trim: Trim, isRoomy: boolean): Choice[] | null {
  const choiceOf = (plan: Plan, temper: Temper, needless = 0): Choice => {
    const m = measure(before, plan.day);
    return {
      id: idOf(plan.day),
      day: plan.day,
      plan,
      problems: m.problems,
      ends: endings(before, plan.day),
      cost: temper.weigh(m) + needless * NEEDLESS,
    };
  };
  const ends = new Map(ideas.map((idea) => [idea, endings(before, idea.day)]));
  const pools = TEMPERS.map(
    (temper) =>
      new Map(
        ideas.map((idea): [string, Choice] => [
          idea.id,
          {
            id: idea.id,
            day: idea.day,
            ends: ends.get(idea)!,
            problems: idea.measure.problems,
            cost: temper.weigh(idea.measure),
          },
        ]),
      ),
  );

  /** The cheapest that is different enough from the others. */
  const choose = (i: number, others: string[][]): Choice | undefined => {
    const pool = pools[i]!,
      temper = TEMPERS[i]!;
    while (pool.size) {
      const choice = cheapest([...pool.values()], others, isRoomy);
      if (choice.plan) return choice;
      pool.delete(choice.id);
      const whole = replay(before, choice.day);
      // The levers have the last word, also on whether it still works when they made it.
      if (!whole || troubles(whole.day, before).length > choice.problems) continue;
      const least = choiceOf(trim(whole, temper), temper);
      if (!pool.get(least.id)?.plan) pool.set(least.id, least);
      // On a day with room a plan may keep more than it needs, when that is what makes it different.
      const needless = whole.pulls.length - least.plan!.pulls.length;
      if (isRoomy && needless && isHarmless(measure(before, least.day), measure(before, whole.day), temper))
        pool.set(choice.id, choiceOf(whole, temper, needless));
    }
    return undefined;
  };

  const picks: Choice[] = [];
  const others = (i: number) => picks.filter((_, j) => j !== i).map((p) => p.ends);
  // Everybody picks in turn, away from what the others have. Then everybody may think again, now that all eight are known.
  for (let round = 0; round < ROUNDS; round++) {
    for (const [i, temper] of TEMPERS.entries()) {
      let mine = choose(i, others(i));
      if (mine && isRoomy && looksAlike(mine.ends, others(i))) {
        for (const day of variants(asking, { ...asking, things: mine.day.things })) {
          const id = idOf(day),
            m = measure(asking, day);
          if (!pools[i]!.has(id) && !m.problems)
            pools[i]!.set(id, { id, day, ends: endings(before, day), problems: 0, cost: temper.weigh(m) });
        }
        mine = choose(i, others(i));
      }
      if (!mine) return null;
      picks[i] = mine;
    }
  }
  const quieten = () => {
    const way = fewerMessages(before, ideas, picks, isRoomy);
    if (way) picks[QUIET] = choiceOf(way, TEMPERS[QUIET]!);
    return way !== null;
  };
  if (!isRoomy) return (quieten(), picks);
  // Now that all of them are different, take out what is not even needed for that. A plan with less in it may need fewer messages.
  for (let round = 0; quieten() || !round; round++) {
    if (round === ROUNDS || picks.some((p, i) => looksAlike(p.ends, others(i)))) return null;
    for (const [i, temper] of TEMPERS.entries())
      picks[i] = choiceOf(
        trim(picks[i]!.plan!, temper, (less) => !looksAlike(endings(before, less.day), others(i))),
        temper,
      );
  }
  return picks;
}

const QUIET = TEMPERS.findIndex(({ key }) => key === "quiet");
/** Another plan for whoever tells the fewest people, when one of the other seven that works needs fewer messages. */
function fewerMessages(before: Day, ideas: Idea[], picks: Choice[], isRoomy: boolean): Plan | null {
  const count = ({ day }: Choice) => messages(measure(before, day)),
    others = picks.filter(({ problems }, i) => i !== QUIET && !problems),
    least = Math.min(...others.map(count));
  if (count(picks[QUIET]!) <= least) return null;
  const ends = others.map((one) => one.ends);
  const closeness = (day: Day) =>
    +looksAlike(endings(before, day), ends) + +others.some((other) => isAlike(before, day, other.day));
  const found = ideas.map(({ day, measure }) => ({ day, more: measure }));
  const days = others.map(({ day }) => day);
  const [first] = quietWays(before, found, days, least, closeness, isRoomy);
  return first ?? null;
}

type Measure = ReturnType<typeof measure>;
/** To be different a plan may do more than it needs. But nothing against its own name, and nothing that gives up something big. */
const isHarmless = (least: Measure, more: Measure, temper: Temper) =>
  temper.does(more) >= temper.does(least) && more.gaveUpBig <= least.gaveUpBig;

function cheapest(choices: Choice[], others: string[][], isRoomy: boolean): Choice {
  let lowest = Infinity,
    found = choices[0]!;
  for (const choice of choices) {
    let cost = choice.cost;
    for (const ends of others) if (cost < lowest) cost += apart(choice.ends, ends, isRoomy);
    if (cost < lowest) [found, lowest] = [choice, cost];
  }
  return found;
}
