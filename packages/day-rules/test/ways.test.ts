// What a model gets to pick from. It is quick because it never has to try something that cannot be.
import { expect, it } from "vitest";
import { applyShock, plan, problems, pull, SAMPLES, TEMPERS, tidied, ways } from "../src/index.ts";
import type { Day, Thing } from "../src/index.ts";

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

it("when nothing helps by itself, it lists what does together", () => {
  const thing: Omit<Thing, "key" | "title" | "start" | "end" | "doer" | "where" | "place"> = {
    ...{ with: [], weight: 2, firm: [], light: false, state: "on", stuck: null },
  };
  // Ben was to pick Mia up, and he is ill. The only other person who can is at work until five.
  const day: Day = {
    ...{ minute: 420, travel: 20, wrong: "Ben is ill." },
    people: [
      { key: "you", name: "You", role: "you", side: "home", ink: 0 },
      { key: "ben", name: "Ben", role: "adult", side: "home", ink: 1 },
      { key: "mia", name: "Mia", role: "child", side: "home", ink: 2 },
    ],
    things: [
      {
        ...thing,
        key: "work",
        title: "Work",
        start: 540,
        end: 1020,
        doer: "you",
        where: "Office",
        place: "work",
      },
      {
        ...{
          ...thing,
          key: "pickup",
          title: "Pick up Mia",
          start: 915,
          end: 935,
          doer: "ben",
          with: ["mia"],
        },
        ...{ where: "School", place: "school", weight: 3, firm: ["time", "place", "today"] },
      },
    ],
    blocks: [{ key: "ill", who: "ben", from: 0, until: 1440, where: null, why: "Ben is ill" }],
  };
  expect(problems(day)).not.toEqual([]);
  const all = ways(day, day, TEMPERS[0]!).flatMap(({ ways }) => ways);
  const best = all.filter(({ fixes }) => fixes > 0);
  expect(best.length).toBeGreaterThan(0);
  for (const { pulls } of best) expect(problems(after(day, pulls), day)).toEqual([]);
});
