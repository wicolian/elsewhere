import { expect, it } from "vitest";
import { applyShock, changes, plan, problems, pull, read, SAMPLES, TEMPERS } from "../src/index.ts";
import type { Block, Day } from "../src/index.ts";

// Two days people really typed. The first plans had Sam picking up Sam, and Priya doing the call with Priya.
const typed = (text: string, minute: number): Day => {
  const { day, shock } = read(text, { minute });
  return applyShock(day, shock!);
};
const NIGHT = typed(
  "Today: 10:30pm call with Priya, 11 pack for the trip, 11:30pm pick up Sam from the station with Dad. The call moved to 11.",
  18 * 60,
);
const TOMORROW =
  "Tomorrow 9 standup, 11 dentist, lunch with Sam at 1, pick up Leo from school at 3, dinner with mum at 7.";
const thing = (day: Day, word: string) => day.things.find((t) => t.title.toLowerCase().includes(word))!;
const refusal = (day: Day, name: string, args: unknown) => {
  try {
    return pull(day, name, args).says;
  } catch (error) {
    return (error as Error).message;
  }
};

it("nobody can take over a thing that is about them, or that only you can do", () => {
  const give = (word: string, to: string) => refusal(NIGHT, "hand", { thing: thing(NIGHT, word).key, to });
  expect(give("pick up", "sam")).toBe(
    "Picking up Sam from the station is about Sam, so Sam can't do it for you. Ask somebody else.",
  );
  expect(give("call", "priya")).toBe(
    "Nobody can be in the call with Priya for you. Move it, or leave it for another day.",
  );
  expect(give("pack", "dad")).toBe(
    "Nobody can pack for the trip for you. Move it, or leave it for another day.",
  );
  expect(give("pick up", "dad")).toBe("Dad picks up Sam from the station instead of you.");
});

it("knows it from the name alone, when whoever wrote the day down forgot to say so", () => {
  const forgot: Day = { ...NIGHT, things: NIGHT.things.map((t) => ({ ...t, firm: [] })) };
  expect(refusal(forgot, "hand", { thing: thing(forgot, "call").key, to: "dad" })).toMatch(
    /^Nobody can be in the call with Priya for you/,
  );
  expect(refusal(forgot, "move", { thing: thing(forgot, "pick up").key, start: 22 * 60 })).toMatch(
    /^The time of picking up Sam from the station is fixed/,
  );
});

it("a colleague does not do things with your child, not even on a screen", () => {
  const people = SAMPLES[0]!.day.people.filter((p) => ["you", "leo", "maya"].includes(p.key));
  const day = pull({ minute: 480, travel: 20, wrong: null, people, things: [], blocks: [] }, "add", {
    title: "Story time",
    place: "online",
    start: 600,
    minutes: 30,
    with: ["leo"],
  }).day;
  expect(refusal(day, "hand", { thing: "story-time", to: "maya" })).toBe(
    "Maya is somebody from work and can't do the story time for you. Ask family or a friend.",
  );
});

it("the checker finds it too, in a day no lever made", () => {
  const swapped = (word: string, doer: string): Day => ({
    ...NIGHT,
    blocks: [],
    travel: 0,
    things: [{ ...thing(NIGHT, word), doer, with: [] }],
  });
  expect(problems(swapped("pick up", "sam"), NIGHT).map((p) => p.says)).toEqual([
    "Sam can't pick up Sam from the station for you.",
  ]);
  expect(problems(swapped("call", "dad"), NIGHT).map((p) => p.says)).toEqual([
    "Dad can't be in the call with Priya for you.",
  ]);
  expect(problems(swapped("pick up", "dad"), NIGHT)).toEqual([]);
});

it("no plan of a typed day has anybody do that, and whoever arrives by train is met on time", () => {
  for (const { key } of TEMPERS) {
    const after = plan(NIGHT, key).day;
    expect(problems(after, NIGHT)).toEqual([]);
    expect(thing(after, "call").doer).toBe("you");
    expect(thing(after, "pack")).toMatchObject({ doer: "you", state: "on" });
    expect(["you", "dad"]).toContain(thing(after, "pick up").doer);
    expect(thing(after, "pick up").start).toBe(23.5 * 60);
  }
});

it("moves the thing they named, not the one that happens to be at that hour", () => {
  expect(thing(NIGHT, "call").start).toBe(23 * 60);
  expect(thing(NIGHT, "pack").start).toBe(23 * 60);
  const { day, shock } = read(`${TOMORROW} the 11 got moved to 3`, { minute: -180 });
  expect(shock!.move).toMatchObject([{ thing: thing(day, "dentist").key, start: 15 * 60 }]);
});

it("a child who is ill before school stays home all day, and one who is at school is fetched now", () => {
  const before = read(`${TOMORROW} Leo is ill.`, { minute: -180 });
  expect(before.unsure.map((u) => u.says)).toContain("Leo stays home, so there is no pick-up.");
  const home = applyShock(before.day, before.shock!);
  expect(thing(home, "pick up")).toMatchObject({
    state: "off",
    stuck: "Leo stays home, so there is no pick-up.",
  });
  expect(thing(home, "look after")).toMatchObject({ start: 8 * 60, end: 18 * 60 });
  expect(problems(home).some((p) => p.things.includes(thing(home, "pick up").key))).toBe(false);

  const school = typed(`${TOMORROW} Leo is ill.`, 9.5 * 60);
  expect(thing(school, "pick up").start).toBeLessThan(10.5 * 60);
  expect(thing(school, "look after").start).toBeGreaterThan(thing(school, "pick up").end);
});

it("nobody packs when the plane is gone, or revises after the exam", () => {
  const day = read("Revise at 8, exam at 10, pack at 12, flight to Rome at 3pm", { minute: 420 }).day;
  expect(refusal(day, "move", { thing: "pack", start: 20 * 60 })).toBe(
    "8 pm is on the other side of the flight to Rome, and packing is not there. Pick a time before it.",
  );
  expect(refusal(day, "later", { thing: "revise" })).toBe(
    "The exam is today, so there is no point in revising another day. Drop it, or pick a time before 10 am.",
  );
});

it("calls a thing by a name you can say", () => {
  const after = pull(NIGHT, "move", { thing: thing(NIGHT, "pack").key, start: 19 * 60 }).day;
  expect(changes(NIGHT, after).map((c) => c.says)).toEqual([
    "Packing for the trip moves from 11 pm to 7 pm.",
  ]);
});

it("says which part somebody takes over, when a thing is in parts", () => {
  const { day } = read("Look after Leo from 9 to 5", { minute: 480 });
  const care = thing(day, "look after");
  const people = SAMPLES[0]!.day.people.filter((p) => p.key === "dad");
  const parts: Day = {
    ...day,
    people: [...day.people, ...people],
    things: [
      { ...care, end: 13 * 60 },
      { ...care, key: `${care.key}~2`, start: 13 * 60 },
    ],
  };
  const after = pull(parts, "hand", { thing: `${care.key}~2`, to: "dad" }).day;
  expect(changes(parts, after).map((c) => c.says)).toEqual([
    "Dad looks after Leo from 1 pm to 5 pm instead of you.",
  ]);
});

it("does not ask whoever said no again, for another time", () => {
  const people = SAMPLES[0]!.day.people.filter((p) => ["you", "jo", "dad"].includes(p.key));
  const no: Block = { key: "no", who: "dad", from: 600, until: 630, where: null, why: "Dad said no." };
  let day: Day = { minute: 480, travel: 20, wrong: null, people, things: [], blocks: [no] };
  for (const title of ["Tidy the garage", "Meet the plumber"])
    day = pull(day, "add", { title, place: "home", start: 600, minutes: 30 }).day;
  for (const { key } of TEMPERS)
    expect(
      plan(day, key).day.things.map((t) => t.doer),
      key,
    ).not.toContain("dad");
});

it("lets you add what only you can do", () => {
  const { day } = read("12 lunch with Sam", { minute: 480 });
  const { day: after } = pull(day, "add", { title: "Dentist", place: "clinic", start: 600, minutes: 30 });
  expect(after.things.find((t) => t.title === "Dentist")?.doer).toBe("you");
});
