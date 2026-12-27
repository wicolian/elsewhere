// A no begins another round, and what the round before gave up is still gone. Whoever sums up a plan says that.
import { applyShock, SAMPLES, type Day } from "day-rules";
import { expect, test } from "vitest";
import { inShort, pitch } from "../../../convex/talk/pitch";
import { lossesOf } from "./friends";
import { doingWithout } from "./words";

const { day, shocks } = SAMPLES[0]!;
const without = (from: Day, state: "off" | "later", ...keys: string[]): Day => ({
  ...from,
  things: from.things.map((one) => (keys.includes(one.key) ? { ...one, state } : one)),
});
const fever = applyShock(day, shocks[0]!);
const plan = (...things: string[]) => ({
  changes: things.map((thing) => ({ thing })),
  letters: [],
  untrue: null,
});
/** Swimming went with the plan they kept, and then Dad said no. */
const second = without(fever, "off", "swim");

test("a plan after a no names what was lost before it, and never says only", () => {
  const now = without(second, "later", "lunch");
  expect(pitch("keep", second, now, plan("lunch"))).toContain(
    "Swimming with Leo is already off. Lunch with Dad goes too.",
  );
  expect(pitch("keep", second, now, plan("lunch"))).not.toMatch(/\bonly\b/i);
  expect(inShort("keep", second, now, plan("lunch"))).toBe("Lunch with Dad goes too");
});

test("the first plan still says only", () => {
  expect(pitch("keep", fever, second, plan("swim"))).toContain("Only swimming with Leo won’t run today.");
});

test("the end counts what was called off as well as what waits", () => {
  expect(lossesOf(without(second, "later", "lunch"))).toBe(
    "Swimming with Leo is off today. Lunch with Dad waits for another day.",
  );
});

test("after somebody can’t, no planner is seen giving them the job again", () => {
  const says = "Dad looks after Leo from 10:50 am to 12:50 pm. Jo looks after Leo from 12:50 pm to 6 pm.";
  expect(doingWithout(says, "Dad")).toBe("Jo looks after Leo from 12:50 pm to 6 pm.");
  expect(doingWithout("Dad looks after Leo from 10:50 am to 6 pm.", "Dad")).toBe(
    "Looking for somebody instead of Dad",
  );
  expect(doingWithout("Lunch with Dad waits for another day.", "Dad")).toBe(
    "Lunch with Dad waits for another day.",
  );
});
