// What people ask of all eight plans: "not Dad", "home by five", "lunch stays". A plan keeps it, or says that it can't.
import { expect, it } from "vitest";
import { applyShock, plan, problems, pull, SAMPLES, TEMPERS, unkept, ways } from "../src/index.ts";
import type { Day, Wanted } from "../src/index.ts";

const broken = (sample: string, shock: string): Day => {
  const { day, shocks } = SAMPLES.find(({ key }) => key === sample)!;
  return applyShock(
    day,
    shocks.find(({ key }) => key === shock)!,
  );
};
const asking = (day: Day, ...all: Wanted[]): Day => ({
  ...day,
  wishes: all.map((one, i) => ({ key: `wish-${i}`, says: "", ...one })),
});
const eight = (day: Day) => TEMPERS.map(({ key }) => plan(day, key));
const ALL = ["time", "who", "place", "today"] as const;

const CAN_BE: [string, string, Wanted][] = [
  ["parent", "car", { kind: "spare", who: "dad" }],
  ["parent", "car", { kind: "home", from: 17 * 60 }],
  ["parent", "pitch", { kind: "free", from: 18 * 60, until: 24 * 60 }],
  ["parent", "car", { kind: "keep", thing: "lunch", what: [...ALL] }],
  ["photographer", "flight", { kind: "drive" }],
  ["photographer", "flight", { kind: "spare", who: "noor" }],
  ["student", "exam", { kind: "keep", thing: "flat", what: [...ALL] }],
];
it.each(CAN_BE)("%s, %s: all eight do what they were asked, %o", (sample, shock, wish) => {
  const day = broken(sample, shock),
    asked = asking(day, wish);
  // Without a word about it, some plan does otherwise.
  expect(eight(day).some((one) => unkept(asked, one.day).length > 0)).toBe(true);
  for (const one of eight(asked)) {
    expect(unkept(asked, one.day)).toEqual([]);
    expect(problems(one.day, asked)).toEqual([]);
  }
});

it("a wish that no plan can keep costs the day nothing, and every plan says which one it is", () => {
  const day = broken("parent", "fever"),
    asked = asking(day, { kind: "keep", thing: "swim", what: ["today"] }, { kind: "spare", who: "dad" });
  for (const { day: after } of eight(asked)) {
    expect(problems(after, asked)).toEqual([]);
    expect(unkept(asked, after)).toEqual([
      { wish: "wish-0", says: "Swimming with Leo does not happen. No plan can change that.", never: true },
    ]);
  }
});

it("two wishes that shut each other out: one is kept, and nobody hears that the other never could be", () => {
  const dinner: Wanted = { kind: "keep", thing: "dinner", what: [...ALL] },
    day = broken("parent", "car");
  for (const { day: after } of eight(asking(day, dinner)))
    expect(unkept(asking(day, dinner), after)).toEqual([]);
  const asked = asking(day, { kind: "home", from: 17 * 60 }, dinner);
  for (const { day: after } of eight(asked))
    expect(unkept(asked, after)).toEqual([
      {
        wish: "wish-1",
        says: "The birthday dinner for Jo is at home now. Not all of your wishes go together.",
        never: true,
      },
    ]);
});

it("with nothing broken, a wish is something to plan for", () => {
  const day = SAMPLES.find(({ key }) => key === "parent")!.day,
    asked = asking(day, { kind: "free", from: 18 * 60, until: 24 * 60 });
  expect(unkept(asked, asked)).toHaveLength(1);
  expect(unkept(asked, plan(asked, "keep").day)).toEqual([]);
});

it("nothing on the list for a model asks somebody they want to leave alone", () => {
  const day = asking(broken("parent", "car"), { kind: "spare", who: "dad" });
  const all = TEMPERS.flatMap((temper) => ways(day, day, temper).flatMap((one) => one.ways));
  expect(all.length).toBeGreaterThan(0);
  for (const { pulls } of all) {
    const after = pulls.reduce((now, { name, args }) => pull(now, name, args).day, day);
    expect(unkept(day, after)).toEqual([]);
  }
});

it("taken back, a wish leaves nothing behind", () => {
  const day = broken("parent", "car");
  for (const { key } of TEMPERS)
    expect(plan({ ...asking(day, CAN_BE[0]![2]), wishes: [] }, key).pulls).toEqual(plan(day, key).pulls);
});
