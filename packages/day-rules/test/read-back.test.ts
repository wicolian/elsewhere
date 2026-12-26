// What somebody typed comes back to them: every trouble by itself, and no length that hides a clash.
import { expect, it } from "vitest";
import { applyShock, plan, problems, pull, read, TEMPERS, unsolved } from "../src/index.ts";
import type { Day, Person } from "../src/index.ts";

const heard = (text: string) =>
  read(text, { minute: 480 }).troubles.map(({ from, to, acts }) => [text.slice(from, to), acts]);

it("gives back every trouble in their words, also what no plan can mend", () => {
  expect(heard("pitch at 2:30. my car just died and the demo laptop is at the office")).toEqual([
    ["my car just died", true],
    ["the demo laptop is at the office", false],
  ]);
  expect(heard("woke up with a migraine, pitch at 2:30, nobody turned up and the tent ripped")).toEqual([
    ["woke up with a migraine", true],
    ["nobody turned up", false],
    ["the tent ripped", false],
  ]);
  expect(heard("9 standup, 11 dentist, lunch with Sam at 1, kids are with my mum")).toEqual([]);
});

it.each([
  ["pitch at 2:30, pick up Pip from school at 3", 60],
  ["interview at 10, dentist at 10:30", 60],
  ["standup at 9 for 15 min, dentist at 9:30", 15],
])("does not shorten a thing so far that the clash is gone: %s", (text, minutes) => {
  const { day } = read(text, { minute: 480 });
  expect(day.things[0]!.end - day.things[0]!.start).toBe(minutes);
  expect(day.things).toHaveLength(2);
  expect(problems(day).length > 0).toBe(minutes === 60);
});

it("nobody hands an errand, a lift or a child to a group, a guest or a client", () => {
  const { day: typed } = read("pick up Pip from school at 3, groceries at 3, dentist at 3", { minute: 480 });
  const crowd = ["The six friends", "The client", "Investors", "Wedding guests"].map((name, i): Person => ({
    key: `crowd-${i}`,
    name,
    role: "adult",
    side: "home",
    ink: 1,
  }));
  const day: Day = { ...typed, people: [...typed.people, ...crowd] },
    keys = crowd.map(({ key }) => key);
  for (const { key } of TEMPERS)
    for (const { doer, ride } of plan(day, key).day.things) {
      expect(keys).not.toContain(doer);
      expect(keys).not.toContain(ride);
    }
  for (const to of keys)
    expect(() => pull(day, "hand", { thing: day.things[0]!.key, to })).toThrow(/Ask one person you know/);
});

it("says which troubles a plan leaves as they are", () => {
  const { day, shock } = read("pitch at 2:30, dinner at 7. I have a migraine", { minute: 480 });
  const broken: Day = {
    ...applyShock(day, shock!),
    troubles: [
      { says: "I have a migraine", acts: true },
      { says: "the demo laptop is at the office", acts: false },
    ],
  };
  expect(unsolved(broken)).toEqual(["I have a migraine", "the demo laptop is at the office"]);
  const saved = plan(broken, "keep").day;
  expect(problems(saved, broken)).toEqual([]);
  expect(unsolved(saved, broken)).toEqual(["the demo laptop is at the office"]);
});
