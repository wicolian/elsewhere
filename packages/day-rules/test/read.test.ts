import { expect, it } from "vitest";
import { problems, read, SAMPLES } from "../src/index.ts";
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

it.each(["3 sharp", "3 on the dot", "at 3 prompt", "at 3 o'clock sharp", "3pm sharp"])(
  "a time somebody means to the minute is a time: %s",
  (when) => {
    const { day, unsure } = read(`9am standup, school pickup ${when} for Zuzu, train at 5:15pm`, {
      minute: 480,
    });
    expect(unsure).toEqual([]);
    expect(day.things.map(({ title, start }) => [title, start])).toEqual([
      ["Standup", 540],
      ["School pickup for Zuzu", 900],
      ["Train", 1035],
    ]);
  },
);
