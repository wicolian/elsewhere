import { expect, it } from "vitest";
import { applyShock, problems, SAMPLES } from "../src/index.ts";
import type { Day, Thing } from "../src/index.ts";
import { PEOPLE, someDay } from "./days.ts";
import { slowProblems } from "./slow.ts";

it("agrees with a step by step walk through 6000 made up days", () => {
  let broken = 0;
  for (let seed = 0; seed < 6000; seed++) {
    const day = someDay(seed);
    const fast = new Set(problems(day).map((p) => `${p.kind}: ${[...p.things].sort()}`));
    const slow = slowProblems(day);
    expect(fast, `day ${seed}`).toEqual(slow);
    if (slow.size) broken++;
  }
  // Both kinds of day have to come up, or this proves nothing.
  expect(broken).toBeGreaterThan(1000);
  expect(broken).toBeLessThan(5000);
}, 60_000);

const thing = (given: Partial<Thing> & Pick<Thing, "title">): Thing => ({
  key: given.title,
  place: "work",
  where: "Office",
  start: 660,
  end: 720,
  doer: "you",
  with: [],
  weight: 1,
  firm: [],
  light: false,
  state: "on",
  stuck: null,
  ...given,
});
const day = (things: Thing[], more: Partial<Day> = {}): Day => ({
  minute: 521,
  travel: 20,
  wrong: null,
  people: PEOPLE,
  things,
  blocks: [],
  ...more,
});
const dentist = thing({ title: "Dentist", place: "clinic", where: "Dentist", start: 660, end: 700 });
const says = (...args: Parameters<typeof problems>) => problems(...args).map((p) => p.says);

it("says what is wrong in one plain sentence", () => {
  const call = thing({ title: "11:00 call", place: "online", where: "Online" });
  expect(says(day([dentist, call]))).toEqual([
    "You can't be at the dentist and in the 11:00 call at the same time.",
  ]);
  expect(says(day([dentist, thing({ title: "Pick up Leo", start: 690, end: 710 })]))).toEqual([
    "You can't be at the dentist and pick up Leo at the same time.",
  ]);
  expect(says(day([dentist, thing({ title: "Big pitch", start: 710, end: 760 })]))).toEqual([
    "You have only 10 minutes to get from the dentist to the big pitch, and it takes 20.",
  ]);
  expect(says(day([thing({ title: "Pick up Leo", doer: null, start: 900, end: 915 })]))).toEqual([
    "Nobody is there to pick up Leo at 3 pm.",
  ]);
  expect(says(day([thing({ title: "Swimming", doer: "leo" })]))).toEqual([
    "Leo is a child and can't be in charge of swimming.",
  ]);
  expect(says(day([thing({ title: "Pick up Leo", state: "off", firm: ["today"] })]))).toEqual([
    "Somebody still has to pick up Leo today.",
  ]);
  expect(says(day([thing({ title: "Flight to Porto", stuck: "The flight is cancelled." })]))).toEqual([
    "The flight is cancelled, so the flight to Porto can't happen as planned.",
  ]);
  expect(
    says(
      day([dentist], {
        blocks: [{ key: "ill", who: "you", from: 0, until: 1440, where: "Home", why: "You are sick." }],
      }),
    ),
  ).toEqual(["You are sick, so you can't be at the dentist."]);
});

it("catches a thing that was moved into the past, also when it would be over by now", () => {
  const before = day([thing({ title: "Stand-up", start: 540, end: 555 })]);
  const after = day([{ ...before.things[0]!, start: 480, end: 495 }]);
  expect(problems(after)).toEqual([]);
  expect(says(after, before)).toEqual(["The stand-up can't start at 8 am, because it is already 8:41 am."]);
});

it("every sample day works until something goes wrong, and then at least three things break", () => {
  for (const sample of SAMPLES) {
    expect(problems(sample.day), sample.key).toEqual([]);
    for (const shock of sample.shocks) {
      const broken = new Set(problems(applyShock(sample.day, shock)).flatMap((p) => p.things));
      expect(broken.size, `${sample.key}, ${shock.key}`).toBeGreaterThanOrEqual(3);
    }
  }
});

it("a shock told late starts late, and nothing it brings is in the past", () => {
  const [parent] = SAMPLES;
  const late = { ...parent!.day, minute: 620 };
  const after = applyShock(late, parent!.shocks[0]!);
  const now = (key: string) => after.things.find((t) => t.key === key)!;
  expect(now("pickup").start).toBe(620);
  // Leo still needs somebody until the same hour, and there is still time to get home.
  expect(now("care").end).toBe(1080);
  expect(now("care").start - now("pickup").end).toBeGreaterThanOrEqual(after.travel);
  expect(problems(after, late).filter((p) => p.kind === "past")).toEqual([]);
});
