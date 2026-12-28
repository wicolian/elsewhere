import { expect, it } from "vitest";
import { applyShock, clock, plan, problems, read, SAMPLES, TEMPERS } from "../src/index.ts";
import { dice } from "./days.ts";
import { dayOf, nowOf, SAID, score } from "./said/score.ts";

const WORDS = [...new Set(SAID.flatMap((s) => s.text.split(/\s+/)))];
const ODD = [
  "",
  " ",
  "\n",
  "\n\n",
  ",",
  ".",
  "-",
  ":",
  "~",
  "@",
  "(",
  ")",
  "'",
  "’s",
  "é",
  "İ",
  "ß",
  "👩‍👧",
  "9:99",
  "25:00",
  "0",
  "24",
  "2400",
  "$1",
  "\\",
  "[",
  "{",
  "*",
  "+",
  "?",
  "constructor",
  "__proto__",
  "half",
  "past",
  "until",
  "with",
  "and",
  "to",
  "a.m.",
];

it("never throws, and always points into the text", () => {
  for (let seed = 0; seed < 4000; seed++) {
    const { one, upTo, chance } = dice(seed);
    const text = Array.from({ length: upTo(30) }, () => (chance(0.3) ? one(ODD) : one(WORDS))).join(
      chance(0.9) ? " " : "",
    );
    const day = chance(0.5) ? one(SAMPLES).day : undefined;
    const found = read(text, { minute: 480, day });
    problems(found.day);
    const keys = found.day.things.map((t) => t.key);
    expect(new Set(keys).size, text).toBe(keys.length);
    const people = new Set(found.day.people.map((p) => p.key));
    for (const t of found.day.things) {
      expect(t.end > t.start && Number.isInteger(t.start) && Number.isInteger(t.end), text).toBe(true);
      for (const who of [t.doer!, ...t.with]) expect(people.has(who), `${text}: ${who}`).toBe(true);
    }
    for (const p of [...found.pieces, ...found.unsure])
      expect(p.from >= 0 && p.from < p.to && p.to <= text.length, text).toBe(true);
    for (const p of found.pieces) if (p.thing !== null) expect(keys, text).toContain(p.thing);
  }
}, 30_000);

it("reads the sixty inputs as well as we say it does", () => {
  // The answers were written down before the reader was. What it can't read it may leave open, but it never says something wrong.
  const verdicts = SAID.map(
    (said) => score(said, read(said.text, { minute: nowOf(said), day: dayOf(said) })).verdict,
  );
  expect(verdicts.filter((v) => v === "right").length).toBeGreaterThanOrEqual(55);
  expect(verdicts).not.toContain("wrong");
});

it.each(["dad looks after Leo from 4 to 6", "Dad is looking after Leo from 4 to 6"])(
  "knows who does it: %s",
  (text) => {
    const { day } = read(text, { minute: 480 });
    expect(day.things).toMatchObject([
      { title: "Look after Leo", doer: "dad", with: ["leo"], start: 16 * 60, end: 18 * 60 },
    ]);
    expect(day.people.find((p) => p.key === "leo")?.role).toBe("child");
  },
);

it.each([
  ["Dentist at 3 with Ada, work 9 to 1", ["Ada child home"]],
  ["Ada's dentist at 3, work 9 to 1", ["Ada child home"]],
  ["Playground with Ada at 4, work 9 to 1", ["Ada child home"]],
  ["Doctor at 10 with my husband Raj, work 1 to 5", ["Raj adult home"]],
  ["Appointment with Dr. Shah at 3, call Mrs. Jones at 9", ["Doctor Shah desk work", "Mrs Jones adult work"]],
  ["Drop Leo at St. Mary's at 8:30 am", ["Leo child home"]],
])("nobody asks a child or Mrs Jones to do the school run: %s", (text, people) => {
  const { day, unsure } = read(text, { minute: 420 });
  const named = day.people.filter((p) => p.role !== "you" && !p.name.startsWith("The "));
  expect(named.map((p) => `${p.name} ${p.role} ${p.side}`)).toEqual(people);
  expect(unsure).toEqual([]);
});

it.each([
  ["school pickup 3 sharp for Zuzu, train at 5:15pm", "School pickup for Zuzu"],
  ["school pickup 3 on the dot, train at 5:15pm", "School pickup"],
  ["school pickup at 3 prompt, train at 5:15pm", "School pickup"],
])("three sharp is three o'clock, and no part of the name: %s", (text, title) => {
  const { day, unsure } = read(text, { minute: 480 });
  expect(day.things).toMatchObject([
    { title, start: 15 * 60 },
    { title: "Train", start: 17 * 60 + 15 },
  ]);
  expect(unsure).toEqual([]);
});

it.each([
  [
    "drop the car at the garage before noon, dentist at 2, lunch with mum at 1, recital at 5",
    "the garage says the car won't be ready til 6 and mum just cancelled lunch",
    { title: "Pick up the car", earliest: 18 * 60 },
    ["Lunch with Mum"],
  ],
  [
    "order cake at 10, party at 5",
    "the cake won't be ready until 4",
    { title: "Pick up the cake", earliest: 16 * 60 },
    [],
  ],
  [
    "work 9 to 4, dinner at 7",
    "my prescription is ready after 5",
    { title: "Pick up your prescription", earliest: 17 * 60 },
    [],
  ],
])("what is ready later is one more errand, and moves nothing: %s, %s", (text, news, errand, broken) => {
  const { day } = read(text, { minute: 480 }),
    { shock } = read(news, { minute: 480, day });
  const now = applyShock(day, shock!),
    added = now.things.filter(({ key }) => !day.things.some((one) => one.key === key));
  expect(added.map(({ title }) => title)).toEqual([errand.title]);
  expect(added[0]!.start).toBeGreaterThanOrEqual(errand.earliest);
  expect(added[0]!.end - added[0]!.start).toBeLessThanOrEqual(30);
  for (const { key, start, end } of day.things)
    expect(now.things.find((one) => one.key === key)).toMatchObject({ start, end });
  const about = problems(now).flatMap(({ things }) => things);
  expect(now.things.filter(({ key }) => about.includes(key)).map(({ title }) => title)).toEqual(broken);
});

it("nobody goes for you to what you can't miss, and no plan moves it", () => {
  const { day, unsure } = read("recital 5pm cant miss it, client call at 5, Sam can help", {
    minute: 480,
  });
  expect(unsure).toEqual([]);
  for (const { key } of TEMPERS)
    expect(
      plan(day, key).day.things.find(({ title }) => title === "Recital"),
      key,
    ).toMatchObject({ start: 17 * 60, doer: "you", state: "on" });
});

it("what moved twice already is not the first thing to put off", () => {
  const { day, unsure } = read("dentist at 11, moved twice already, haircut at 11", {
    minute: 480,
  });
  expect(unsure).toEqual([]);
  expect(plan(day, "big").day.things).toMatchObject([
    { title: "Dentist", state: "on" },
    { title: "Haircut", state: "later" },
  ]);
});

it("something that moved is on the day at its new hour, also when that is the first we hear of it", () => {
  const seen = (text: string) => {
    const { day, shock } = read(text, { minute: 480 });
    return [
      (shock ? applyShock(day, shock) : day).things.map(({ title, start }) => `${title} ${clock(start)}`),
      shock?.move.length ?? 0,
    ];
  };
  expect(seen("dentist is moved to 1")).toEqual([["Dentist 1 pm"], 0]);
  expect(seen("standup at 9. Dentist moved from 11 to 1")).toEqual([["Standup 9 am", "Dentist 1 pm"], 0]);
  // They told us about it, so there is still only one of it.
  expect(seen("11 dentist. Dentist is moved to 1")).toEqual([["Dentist 1 pm"], 1]);
  // It could be the sync that moved, so nobody gets a second meeting.
  expect(seen("sync at 9, meeting at 11. The meeting moved to 3")[0]).toHaveLength(2);
  // On a day they are in the middle of, tomorrow is not today.
  const { day } = read("lunch at 1", { minute: 480 });
  expect(read("dentist moved to 3 tomorrow", { minute: 480, day }).day.things).toHaveLength(1);
  // Lunch is not lost behind it. Without a comma nobody knows which hour is whose, so nothing is made up.
  expect(seen("dentist is moved to 1 lunch with Sam at 1")).toEqual([[], 0]);
});

it("the school calls and they say when they fetch the child: that is the one time, and no other is guessed", () => {
  const { day, shock, unsure } = read(
    "dentist at 11 am, pick up Ava from school at 3 pm. School just called. Ava is sick and I need to get her at 11 am.",
    { minute: 8 * 60 },
  );
  const { things } = applyShock(day, shock!),
    on = things.filter(({ state }) => state === "on");
  expect(on.filter(({ place }) => place === "school").map(({ start }) => start)).toEqual([11 * 60]);
  expect(on.find(({ key }) => key === "care-ava")!.start).toBeGreaterThan(11 * 60);
  expect(unsure).toEqual([]);
});

it("a pickup after the school called is by day, is the child's, and the usual one stays the usual one", () => {
  const on = (text: string) => {
    const { day, shock } = read(text, { minute: 8 * 60 });
    return applyShock(day, shock!).things.filter(({ state }) => state === "on");
  };
  const today = on(
    "Design review at 11, gym at 6. The school called, my daughter has a fever and I need to pick her up at 11.",
  );
  const school = today.filter(({ place }) => place === "school");
  expect(school.map(({ start, title }) => [start, title])).toEqual([[11 * 60, "Pick up your daughter"]]);
  expect(school[0]!.stuck).toBeNull();
  expect(today.find(({ key }) => key === "care-daughter")!.start).toBeGreaterThan(11 * 60);
  // Nobody called here, so eleven stays eleven at night.
  expect(
    read("Dinner at 7, movie at 8 with Kim, pick her up at 11", { minute: 8 * 60 }).day.things.at(-1)!.start,
  ).toBe(23 * 60);
});

it("'at 2 instead of 5' moves what was at five, and only when one thing was", () => {
  const starts = (text: string) => {
    const { day, shock } = read(text, { minute: 8 * 60 });
    return (shock ? applyShock(day, shock) : day).things.map(({ start }) => start / 60);
  };
  expect(starts("Exam at 10, shift from 5 to 9. My manager needs me at 2 instead of 5.")).toEqual([10, 14]);
  expect(
    starts("Exam at 10, shift from 5 to 9, call at 5 pm. My manager needs me at 2 instead of 5."),
  ).toEqual([10, 17, 17]);
});

it("somebody ill who still has to be fetched from school is looked after once they are home", () => {
  const { day, shock } = read(
    "My daughter is sick and I need to pick her up from school by 9:30. I have a team call at 10.",
    { minute: 8 * 60 },
  );
  const today = applyShock(day, shock!).things.filter(({ state }) => state === "on");
  const lift = today.find(({ place }) => place === "school")!;
  expect(lift.end).toBe(9 * 60 + 30);
  expect(today.find(({ key }) => key === "care-daughter")!.start).toBeGreaterThan(lift.end);
});

it("the hour a shop closes is no second errand next to the hour they go there", () => {
  const starts = (text: string) =>
    read(text, { minute: 8 * 60 }).day.things.map(({ title, start }) => [title, start / 60]);
  expect(starts("Client call at 3 pm. 5 pm collect dry cleaning before the shop closes at 6.")).toEqual([
    ["Client call", 15],
    ["Collect dry cleaning", 17],
  ]);
  expect(
    starts("3 pm client call, 5 pm collect dry cleaning before the shop closes at 6, 7 pm dinner with Sam"),
  ).toEqual([
    ["Client call", 15],
    ["Collect dry cleaning", 17],
    ["Dinner with Sam", 19],
  ]);
  expect(starts("5 pm pick up the parcel, the post office closes at 6")).toEqual([
    ["Pick up the parcel", 17],
  ]);
  // With no hour of its own it still has to be done by then.
  expect(
    read("Collect the dry cleaning before the shop closes at 6 pm.", { minute: 480 }).day.things,
  ).toEqual([expect.objectContaining({ end: 18 * 60 })]);
});

it("what now runs until six is the same thing, longer, and nothing new", () => {
  const day = (text: string) => {
    const { day: before, shock } = read(text, { minute: 8 * 60 });
    return applyShock(before, shock!).things.map(({ title, start, end }) => [title, start / 60, end / 60]);
  };
  expect(day("Client call at 3 pm. The client call now runs from 3 pm until 6 pm.")).toEqual([
    ["Client call", 15, 18],
  ]);
  expect(day("Work from 9 to 5. Gym at 6:30 pm. My work now runs until 6.").slice(0, 1)).toEqual([
    ["Work", 9, 18],
  ]);
});
