import { measure, plan, problems, TEMPERS } from "../src/index.ts";
import type { Measure, TemperKey } from "../src/index.ts";
import { anyDayThatWorks } from "../test/brute.ts";
import { someDay } from "../test/days.ts";
import { slowProblems } from "../test/slow.ts";
import { madeUp } from "./day.ts";
import { noWay } from "./no-way.ts";
import { referee } from "./referee.ts";

/**
 * The first seed of the days we publish numbers for. Nobody looked at the days from here on while the rules were written.
 * After somebody looks at a day that failed and changes a rule, this has to move on to days that are new again.
 */
export const FIRST = 60_000;

/** What happened to one made-up day. Everything in the tables is counted from these. */
export type DayRecord = {
  seed: number;
  who: string;
  trouble: string;
  wrong: string;
  things: number;
  /** What was broken before anybody made a plan. */
  before: string[];
  /** What each plan leaves broken, as the referee sees it. */
  left: Record<TemperKey, string[]>;
  /** Things that can't happen together, whatever the plan. Null: there may be a way. */
  noWay: string[] | null;
  /** All eight plans together. */
  milliseconds: number;
  did: Record<TemperKey, Pick<Measure, "kept" | "moved" | "handed" | "later" | "dropped"> & { asks: number }>;
};

const eachTemper = <T>(of: (temper: TemperKey) => T) =>
  Object.fromEntries(TEMPERS.map(({ key }) => [key, of(key)])) as Record<TemperKey, T>;

export function recordOf(seed: number): DayRecord {
  const made = madeUp(seed),
    { day } = made;
  const started = performance.now();
  // Asking for one plan makes all eight.
  plan(day, "ask");
  const milliseconds = Math.round(performance.now() - started);
  const left = eachTemper((temper) => referee(made, plan(day, temper).day)),
    proof = noWay(made)?.map((t) => t.title) ?? null;
  if (proof && Object.values(left).some((wrong) => !wrong.length))
    throw new Error(`Day ${seed} has a plan that works and a proof that there is none`);
  return {
    seed,
    who: made.who,
    trouble: made.trouble,
    wrong: made.shock.says,
    things: day.things.length,
    before: [...slowProblems(day)],
    milliseconds,
    left,
    noWay: proof,
    did: eachTemper((temper) => {
      const { kept, moved, handed, later, dropped, asks, tells } = measure(day, plan(day, temper).day);
      return { kept, moved, handed, later, dropped, asks: asks.length + tells.length };
    }),
  };
}

/** Up to three things in four hours, on the half hour: small enough to try every plan that the levers allow. Null: nothing in it has to happen, so any plan would do. */
export function smallDay(seed: number): "works" | "no plan exists" | "missed" | null {
  const day = someDay(seed, { things: 3, step: 30, hours: 4, sane: true });
  if (!problems(day).length || !day.things.some((t) => t.firm.includes("today"))) return null;
  if (TEMPERS.every((t) => !slowProblems(plan(day, t.key).day).size)) return "works";
  return anyDayThatWorks(day, 30) ? "missed" : "no plan exists";
}
