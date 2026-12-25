// What a model gets to pick from. It is quick because it never has to try something that cannot be.
import { expect, it } from "vitest";
import { applyShock, plan, problems, pull, SAMPLES, TEMPERS, tidied, ways } from "../src/index.ts";
import type { Day } from "../src/index.ts";

const shocked = SAMPLES.flatMap((s) =>
  s.shocks.map((shock) => ({ name: `${s.key}, ${shock.key}`, day: applyShock(s.day, shock) })),
);
type Pulls = { name: string; args: object }[];
const after = (day: Day, pulls: Pulls) => pulls.reduce((d, { name, args }) => pull(d, name, args).day, day);

it.each(shocked)("$name: everything on the list can be done, and fixes what it says", ({ day }) => {
  const count = problems(day).length;
  const all = ways(day, day, TEMPERS[0]!).flatMap(({ ways }) => ways);
  expect(all.some(({ fixes }) => fixes > 0)).toBe(true);
  for (const { pulls, fixes } of all) expect(count - problems(after(day, pulls), day).length).toBe(fixes);
});

it("what a finished day did not need goes back to how it was, and the day still works", () => {
  const { day } = shocked[0]!;
  const temper = TEMPERS.find(({ key }) => key === "big")!;
  const good = plan(day, "big");
  // Maya gets the stand-up and gives it back. Now she is out of it, for nothing.
  const messy = after(good.day, [
    { name: "hand", args: { thing: "standup", to: "maya" } },
    { name: "hand", args: { thing: "standup", to: "you" } },
  ]);
  expect(messy.things).not.toEqual(good.day.things);
  const least = tidied(day, messy, temper)!;
  expect(problems(after(day, least), day)).toEqual([]);
  expect(least).toEqual(good.pulls);
  expect(tidied(day, after(day, least), temper)).toBeNull();
});
