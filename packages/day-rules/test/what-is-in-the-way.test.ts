import { expect, test } from "vitest";
import { madeUp } from "../made-up/day.ts";
import { leaveOut, openingOf, plan, problems, SAMPLES, TEMPERS, withFriend } from "../src/index.ts";
import type { Day } from "../src/index.ts";

/** Made up days that no plan can save: one thing or several in the way, a place that is closed, somebody ill, two trips at once. */
const NO_WAY = [60025, 60044, 60066, 60135, 60308, 60382, 60428, 60607, 60873, 60999];

const allWork = (day: Day) => TEMPERS.every(({ key }) => !problems(plan(day, key).day, day).length);

test.each(NO_WAY)("what you can answer on day %i leads to eight plans that work", (seed) => {
  const { day } = madeUp(seed);
  const { friend, things } = openingOf(day)!;
  expect(allWork(leaveOut(day, things))).toBe(true);
  if (friend) expect(allWork(withFriend(day))).toBe(true);
});

test("a day that a plan can save has nothing in the way", () => {
  for (const { day } of SAMPLES) expect(openingOf(day)).toBeNull();
});
