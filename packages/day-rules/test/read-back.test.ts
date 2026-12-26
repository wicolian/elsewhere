// What somebody typed comes back to them: every trouble by itself, and no length that hides a clash.
import { expect, it } from "vitest";
import {
  applyShock,
  letters,
  LEVERS,
  needsTrust,
  plan,
  problems,
  pull,
  read,
  SAMPLES,
  TEMPERS,
  unsolved,
  waitsFor,
} from "../src/index.ts";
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

const PLANNED =
  "call with Bruno at 11, pitch to the client at 2, pick up Pip at 3:30, coffee with Tilda at 5, dinner with Ana at 7";
it.each([
  ["The car broke down and Bruno can only talk at 5", ["The car broke down", "Bruno can only talk at 5"]],
  ["bruno can only do 5, the car won't start", ["bruno can only do 5", "the car won't start"]],
  [
    "Pip has a fever and the client can only do 4 and the bus is on strike",
    ["Pip has a fever", "the client can only do 4", "the bus is on strike"],
  ],
  ["I have a migraine. Bruno is only free after 4", ["I have a migraine", "Bruno is only free after 4"]],
  [
    "Tilda can only make it at 6 plus my train is cancelled",
    ["Tilda can only make it at 6", "my train is cancelled"],
  ],
])("hears each trouble by itself, and does something about it: %s", (text, each) => {
  const { day } = read(PLANNED, { minute: 480 });
  const { troubles } = read(text, { minute: 480, day });
  expect(troubles.map(({ from, to, acts }) => [text.slice(from, to), acts])).toEqual(
    each.map((one) => [one, true]),
  );
});

const [BRUNO, CLIENT] = ["call-with-bruno", "pitch-to-the-client"];
it.each([
  ["Bruno can only talk at 5", BRUNO, 17 * 60, 17 * 60],
  ["The car broke down and Bruno can only talk at 5", BRUNO, 17 * 60, 17 * 60],
  ["Bruno only has time after 4", BRUNO, 16 * 60, 22 * 60],
  ["Bruno can't do it before 2", BRUNO, 14 * 60, 22 * 60],
  ["Bruno can only do it until 10:30", BRUNO, 480, 10 * 60],
  ["the client can't do 2, only 4", CLIENT, 16 * 60, 16 * 60],
])("a plan that keeps its promises keeps the hour somebody has: %s", (text, key, from, to) => {
  const { day } = read(PLANNED, { minute: 480 });
  const { day: heard, shock } = read(text, { minute: 480, day });
  const broken = applyShock(heard, shock!),
    saved = plan(broken, "keep").day,
    thing = saved.things.find((one) => one.key === key)!;
  expect(problems(saved, broken)).toEqual([]);
  expect(thing.state).toBe("on");
  expect(thing.start).toBeGreaterThanOrEqual(from);
  expect(thing.start).toBeLessThanOrEqual(to);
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

it("somebody you only meet today fetches a child once you say so, and a dentist never does", () => {
  const { day } = read("coffee with Tilda at 11, dentist at 1, pick up Mia from school at 3", {
    minute: 480,
  });
  const school = day.things.find(({ title }) => /mia/i.test(title))!.key;
  const keyOf = (name: RegExp) => day.people.find((one) => name.test(one.name))!.key;
  const tilda = keyOf(/Tilda/),
    dentist = keyOf(/dentist/i);
  expect(() => pull(day, "hand", { thing: school, to: tilda })).toThrow(/only somebody you meet/);
  expect([tilda, dentist].map((who) => needsTrust(day, school, who))).toEqual([true, false]);
  const { day: after } = pull(day, "trust", { thing: school, to: tilda });
  expect(after.things.find(({ key }) => key === school)!.doer).toBe(tilda);
  expect(problems(after, day)).toEqual([]);
  expect(() => pull(day, "trust", { thing: school, to: dentist })).toThrow(/is a business/);
  // No plan and no model says it for you.
  expect(LEVERS.map(({ name }) => name)).not.toContain("trust");
});

it("a call that was missed goes to the one hour they have, and not the pitch that is still to come", () => {
  const { day: typed } = read(PLANNED, { minute: 480 });
  const day: Day = { ...typed, minute: 13 * 60 };
  const { shock } = read("Bruno can only talk at 5", { minute: day.minute, day });
  const after = applyShock(day, shock!);
  const at = (title: RegExp) => after.things.find((one) => title.test(one.title))!.start;
  expect([at(/Bruno/), at(/pitch/i)]).toEqual([17 * 60, 14 * 60]);
});

const AT_HOME = "deep work at 9, dentist at 11:30, lunch with Vik at 1, pick up Nia from school at 3";
it.each([
  ["The plumber is coming. I have to be at home from 10:30 am until 2 pm.", 630, 840],
  ["The plumber comes. Between 10:30 and 2 somebody has to be home.", 630, 840],
  ["I have to be home from 10 to 1 because the plumber is coming", 600, 780],
])("is one visit with its hours, and no question: %s", (text, start, end) => {
  const { day } = read(AT_HOME, { minute: 480 });
  const { day: heard, shock, unsure } = read(text, { minute: 480, day });
  expect([unsure, shock]).toEqual([[], null]);
  expect(heard.things.slice(0, day.things.length)).toEqual(day.things);
  expect(heard.things.slice(day.things.length)).toMatchObject([{ title: "Plumber", start, end }]);
  // Nobody cuts the hours the plumber gave.
  for (const { key } of TEMPERS) {
    const parts = plan(heard, key).day.things.filter((one) => one.title === "Plumber" && one.state === "on");
    if (parts.length) expect(parts.reduce((sum, one) => sum + one.end - one.start, 0)).toBe(end - start);
  }
});

it("an hour less with somebody who was told until when is a question to them", () => {
  const { day } = read("workshop with Vik from 1 to 3, coffee with Rae at 5", { minute: 480 });
  const shorter = (title: RegExp) => {
    const { key } = day.things.find((one) => title.test(one.title))!;
    return letters(day, pull(day, "shorten", { thing: key, minutes: 30 }).day);
  };
  expect(shorter(/workshop/i)).toMatchObject([
    { asks: true, text: expect.stringMatching(/finish .* at 1:30 pm/) },
  ]);
  expect(shorter(/coffee/i)).toMatchObject([{ asks: false }]);
});

it("the plumber hears that Vik is home only once Vik has said so", () => {
  const { day } = read("the plumber is coming from 10:30 to 2, dinner with my brother Vik at 7", {
    minute: 480,
  });
  const vik = day.people.find(({ name }) => /vik/i.test(name))!.key,
    visit = day.things.find(({ title }) => /plumber/i.test(title))!.key;
  const { day: after } = pull(day, "hand", { thing: visit, to: vik });
  const all = letters(day, after),
    toPlumber = all.find(({ to }) => to !== vik)!;
  expect(waitsFor(after, all, toPlumber)).toEqual([vik]);
  expect(
    waitsFor(
      after,
      all,
      all.find(({ to }) => to === vik)!,
    ),
  ).toEqual([]);
  const agreed = all.map((one) => (one.to === vik ? { ...one, state: "yes" } : one));
  expect(waitsFor(after, agreed, toPlumber)).toEqual([]);
});

it("nobody gives the table back before Jo has said yes to dinner at home, and Jo's yes is the only one it needs", () => {
  const { day, shocks } = SAMPLES.find(({ key }) => key === "parent")!,
    broken = applyShock(
      day,
      shocks.find(({ key }) => key === "fever")!,
    );
  const after = plan(broken, "keep").day,
    all = letters(broken, after);
  const table = all.find(({ to }) => to === "restaurant")!;
  expect(all.filter(({ asks }) => asks).length).toBeGreaterThan(1);
  expect(waitsFor(after, all, table)).toEqual(["jo"]);
  const agreed = all.map((one) => (one.to === "jo" ? { ...one, state: "yes" } : one));
  expect(waitsFor(after, agreed, table)).toEqual([]);
});

it("the hours they have to be somewhere are kept whole, at home or at work, and another town is neither", () => {
  const { day } = read("standup at 9:30, pick up Leo from school at 3:30, dinner at 7", { minute: 480 });
  const hours = (text: string) =>
    read(text, { minute: 480, day })
      .shock?.blocks.filter(({ who }) => who === "you")
      .map(({ from, until }) => [from, until]) ?? [];
  for (const text of [
    "I'm stuck at work from 3 to 6",
    "I have to be at the office from 3 to 6",
    "I have to be at home from 3 to 6",
  ])
    expect(hours(text), text).toEqual([[900, 1080]]);
  expect(hours("I have to be in Leeds from 3 to 6")).toEqual([]);
});
