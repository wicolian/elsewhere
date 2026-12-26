import { expect, it } from "vitest";
import {
  applyShock,
  changedRows,
  changes,
  letters,
  plan,
  problems,
  pull,
  read,
  SAMPLES,
  TEMPERS,
} from "../src/index.ts";
import type { Day, Person } from "../src/index.ts";
import { madeUp } from "../made-up/day.ts";

/** Every plan of the samples and of sixty made-up days. */
const PLANS = [
  ...SAMPLES.flatMap((s) =>
    s.shocks.map((shock) => ({ name: `${s.key} ${shock.key}`, before: applyShock(s.day, shock) })),
  ),
  ...Array.from({ length: 60 }, (_, seed) => ({ name: `day ${seed}`, before: madeUp(seed).day })),
].flatMap(({ name, before }) =>
  TEMPERS.map((t) => ({ name: `${name}, ${t.key}`, before, after: plan(before, t.key).day })),
);

it("everybody whose day changes gets one letter, and nobody else gets any", () => {
  // What somebody would notice: what they are in, when, where, and who does it.
  const seen = (day: Day, { key }: Person) =>
    day.things
      .filter((t) => t.end > day.minute && t.state === "on" && (t.doer === key || t.with.includes(key)))
      .map((t) => [t.title, t.start, t.end, t.where, t.doer].join())
      .sort();
  for (const { name, before, after } of PLANS) {
    const touched = before.people
      .filter(
        (p) =>
          (p.role === "adult" || p.role === "desk") && seen(before, p).join(";") !== seen(after, p).join(";"),
      )
      .map((p) => p.key);
    expect(
      letters(before, after)
        .map((l) => l.to)
        .sort(),
      name,
    ).toEqual(touched.sort());
  }
});

it("every sentence is plain: no long dashes, no keys, no holes, and an end", () => {
  const plain = (says: string, where: string) => {
    expect(says, where).not.toMatch(
      /[\u2013\u2014\u00b7\u2192]|undefined|null|NaN| {2}|\w+-\w+-\w+|\bDear\b|finds you well/,
    );
    expect(says, where).toMatch(/^\p{Lu}.*[.?]$/u);
    expect(says, where).not.toMatch(/\b(?:[Yy]ou (?:is|does|has|goes|moves)|I (?:is|does|has))\b/);
  };
  for (const { name, before, after } of PLANS) {
    for (const { says } of [...problems(before), ...changes(before, after)]) plain(says, name);
    for (const { text } of letters(before, after)) plain(text, name);
  }
});

it("the changed rows on top of the old day are the new day", () => {
  for (const { name, before, after } of PLANS) {
    const rows = changedRows(before, after),
      now = new Map([...before.things, ...rows.things].map((t) => [t.key, t]));
    expect(
      [...now.values()].sort((a, b) => a.key.localeCompare(b.key)),
      name,
    ).toEqual([...after.things].sort((a, b) => a.key.localeCompare(b.key)));
    expect(
      rows.things.filter((t) => before.things.includes(t)),
      name,
    ).toEqual([]);
  }
});

it("asks when you need a yes, and tells when you don't", () => {
  const { day, shock } = read(
    "9 dentist, 11 call with Priya, pick up Leo from school at 3, dinner with Jo at 7, dad looks after Leo from 4 to 6. My car won't start.",
    { minute: 420 },
  );
  const start = applyShock(day, shock!),
    key = (word: string) => start.things.find((t) => t.title.toLowerCase().includes(word))!.key;
  const letter = (name: string, args: Record<string, unknown>, to: string) =>
    letters(start, pull(start, name, args).day).find((l) => l.to === to);
  expect(letter("hand", { thing: key("pick up"), to: "dad" }, "dad")).toEqual({
    to: "dad",
    asks: true,
    about: [key("pick up")],
    text: "Hi Dad. My car won't start. Could you pick up Leo from school at 3 pm? It would save my day.",
  });
  expect(letter("hand", { thing: key("look"), to: "you" }, "dad")).toMatchObject({
    asks: false,
    text: expect.stringContaining("You don't need to look after Leo any more. I will."),
  });
  expect(letter("move", { thing: key("call"), start: 13 * 60 }, "priya")).toMatchObject({
    asks: true,
    text: expect.stringContaining("from 11 am to 1 pm?"),
  });
  expect(letters(start, start)).toEqual([]);
});

it("to the boss, breakfast with the boss is just breakfast", () => {
  const { day, shock } = read("breakfast with the boss at 8, dentist 11. Trains are on strike.", {
      minute: 400,
    }),
    start = applyShock(day, shock!);
  const [letter] = letters(
    start,
    pull(start, "later", { thing: start.things.find((t) => /boss/.test(t.title))!.key }).day,
  );
  expect(letter?.text).toBe("Hi. Trains are on strike. Can we do breakfast another day? Let me know.");
});

it("two parts of one thing that follow each other with the same person read as one", () => {
  const { day, shocks } = SAMPLES.find((s) => s.key === "parent")!;
  const broken = applyShock(
    day,
    shocks.find((s) => s.key === "fever")!,
  );
  const before = pull(broken, "hand", { thing: "care", to: "dad" }).day;
  const cut = pull(before, "split", { thing: "care", at: 12 * 60 + 30, to: "jo" }).day;
  const said = (now: Day) => changes(before, now).map((c) => c.says);
  expect(said(cut)).toHaveLength(2);
  const parts = cut.things.filter((t) => t.light).map((t) => t.key);
  const yours = parts.reduce((now, thing) => pull(now, "hand", { thing, to: "you" }).day, cut);
  expect(said(yours)).toEqual(["You look after Leo instead of Dad."]);
});

it("says it the way people do: groceries wait, and Sam drops the car at the garage", () => {
  const day = read("drop car at garage at 9, groceries on the way home at 5, Sam can help", {
      minute: 480,
    }).day,
    sam = day.people.find(({ name }) => name === "Sam")!.key;
  const after: Day = {
    ...day,
    things: day.things.map((t) =>
      /groceries/i.test(t.title)
        ? { ...t, state: "later" }
        : /garage/i.test(t.title)
          ? { ...t, doer: sam }
          : t,
    ),
  };
  expect(changes(day, after).map(({ says }) => says)).toEqual([
    "Sam drops the car at the garage instead of you.",
    "Groceries on the way home wait for another day.",
  ]);
});

it("does not name somebody twice for the place that is theirs", () => {
  const { day } = read("pick up Jo from school at 3, Sam takes Jo to ballet at 3", { minute: 480 });
  const both = problems(day).filter(({ says }) => says.startsWith("Jo can't"));
  expect(both.map(({ says }) => says)).toEqual(["Jo can't be at school and at the gym at the same time."]);
});
