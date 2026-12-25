import { expect, it } from "vitest";
import { applyShock, plan, problems, pull, TEMPERS } from "../src/index.ts";
import type { Day, Person, Shock, Thing } from "../src/index.ts";
import { slowProblems } from "./slow.ts";

// A plan once left the baby with nobody: "Taking baby to nursery waits for another day". Another one had school at 4:30 pm.
// These days say nothing about what is fixed. Everybody knows it from the name.
const PEOPLE: Person[] = [
  { key: "you", name: "You", role: "you", side: "home", ink: 0 },
  { key: "mia", name: "Mia", role: "child", side: "home", ink: 1 },
  { key: "dad", name: "Dad", role: "adult", side: "home", ink: 2 },
];
const at = (title: string, start: number, more: Partial<Thing> = {}): Thing => ({
  key: title.toLowerCase().replace(/[^a-z]+/g, "-"),
  title,
  place: "school",
  where: "School",
  start,
  end: start + 30,
  doer: "you",
  with: [],
  weight: 1,
  firm: [],
  light: false,
  state: "on",
  stuck: null,
  ...more,
});
const dayOf = (...things: Thing[]): Day => ({
  minute: 420,
  travel: 20,
  wrong: null,
  people: PEOPLE,
  things,
  blocks: [],
});
const refusal = (day: Day, name: string, args: unknown) => {
  try {
    return pull(day, name, args).says;
  } catch (error) {
    return `No. ${(error as Error).message}`;
  }
};

it.each([
  "School run",
  "Taking baby to nursery",
  "take the kids to school",
  "Drop Mia at the childminder",
  "Kids from school",
  "Get Mia from football",
  "Pick up Mia",
  "Nursery pick-up",
  "Look after Mia",
])("%s happens today and at its hour, and somebody else may do it", (title) => {
  const run = at(title, 510),
    day = dayOf(run);
  for (const [name, args] of [
    ["later", {}],
    ["drop", {}],
    ["move", { start: 990 }],
  ] as const)
    expect(refusal(day, name, { thing: run.key, ...args }), name).toMatch(/^No\. /);
  expect(refusal(day, "hand", { thing: run.key, to: "dad" })).not.toMatch(/^No\. /);
  // Whoever made the plan, both checkers see that a child has nobody.
  const left = dayOf({ ...run, state: "later" });
  expect(problems(left)).toMatchObject([{ kind: "nobody" }]);
  expect([...slowProblems(left)]).toEqual([`nobody: ${run.key}`]);
});

it.each(["Pick up Mia's cake", "School play", "Drop off the car", "Get milk", "Watch a film"])(
  "%s leaves no child waiting",
  (title) => {
    expect(problems(dayOf({ ...at(title, 510), state: "later" }))).toEqual([]);
  },
);

it("no plan moves the school, the shift or the exam to save something else", () => {
  const day = applyShock(
    dayOf(
      at("Taking kids to school", 510),
      at("Meeting", 600, { place: "work", where: "Office", weight: 2 }),
      at("Big pitch", 720, { place: "work", where: "Office", weight: 3 }),
      at("Kids from school", 915),
      at("Evening class", 1080),
      at("Night shift", 1320, { place: "work", where: "Hospital", end: 1800 }),
    ),
    { says: "The car won't start.", travel: 60, add: [], move: [], stuck: [], blocks: [] } satisfies Shock,
  );
  for (const { key } of TEMPERS) {
    const after = plan(day, key).day;
    expect(problems(after, day), key).toEqual([]);
    for (const title of ["Taking kids to school", "Kids from school"])
      expect(
        after.things.find((t) => t.title === title),
        `${key}, ${title}`,
      ).toMatchObject({
        state: "on",
        where: "School",
        start: day.things.find((t) => t.title === title)!.start,
      });
    for (const now of after.things.filter((t) => /class|shift/.test(t.title)))
      expect([day.things.find((t) => t.key === now.key)!.start, now.start], key).toEqual([
        now.start,
        now.start,
      ]);
  }
});
