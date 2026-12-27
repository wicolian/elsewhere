// Which plan somebody reads first.
import { expect, test } from "vitest";
import { measure, SAMPLES } from "day-rules";
import type { Day, TemperKey } from "day-rules";
import { leastLost } from "./compare";
import type { Made } from "./compare";
import { shapeOf } from "./same";

const { day: real } = SAMPLES.find(({ key }) => key === "parent")!;
const without = (...keys: string[]): Day => ({
  ...real,
  things: real.things.map((one) => (keys.includes(one.key) ? { ...one, state: "off" } : one)),
});
const made = (key: TemperKey, day: Day, more: Partial<Made> = {}): Made => ({
  ...{ agent: key as unknown as Made["agent"], key, again: 0, problems: 0, unkept: 0, mark: key },
  ...{ measure: measure(real, day, []), shape: shapeOf(day), day },
  ...more,
});
const first = (...plans: Made[]) => leastLost(plans).map(({ key }) => key);

test("nobody reads first about a plan that gives up swimming and dinner when another gives up only swimming", () => {
  const both = made("evening", without("swim", "dinner")),
    one = made("keep", without("swim")),
    other = made("home", without("lunch"));
  expect(first(both, one)).toEqual(["keep", "evening"]);
  // It gives up something else, so nobody can say that it is less, and the order stays.
  expect(first(other, one)).toEqual(["home", "keep"]);
  expect(first(both, other, one)).toEqual(["home", "keep", "evening"]);
  // A plan that does not work is not better for giving up less.
  expect(first(both, made("keep", without("swim"), { problems: 1 }))).toEqual(["evening", "keep"]);
});
