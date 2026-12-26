import { expect, it } from "vitest";
import { madeUp } from "../made-up/day.ts";
import { referee } from "../made-up/referee.ts";
import { further, isAlike, measure, plan, problems, TEMPERS } from "../src/index.ts";
import type { TemperKey } from "../src/index.ts";

const temperOf = (key: TemperKey) => TEMPERS.find((one) => one.key === key)!;

it("nothing that was fine is given up for a name that stays untrue, unless two plans would be the same", () => {
  let untrue = 0;
  for (let seed = 0; seed < 80; seed++) {
    const made = madeUp(seed),
      before = made.day,
      broken = problems(before).flatMap(({ things }) => things),
      days = TEMPERS.map(({ key }) => ({ key, day: plan(before, key).day }));
    for (const { key, day } of days.filter((one) => one.key === "home" || one.key === "evening")) {
      if (referee(made, day).length || temperOf(key).keeps(measure(before, day))) continue;
      untrue++;
      for (const was of before.things) {
        const now = day.things.filter((t) => t.key.split("~")[0] === was.key);
        if (was.state !== "on" || broken.includes(was.key) || now.some((t) => t.state === "on")) continue;
        const back = { ...day, things: [...day.things.filter((t) => !now.includes(t)), was] };
        const isNeeded =
          problems(back, before).length > 0 ||
          days.some((other) => other.key !== key && isAlike(before, back, other.day));
        expect(isNeeded, `day ${seed}, ${key}: ${was.title} could stay`).toBe(true);
      }
    }
  }
  expect(untrue).toBeGreaterThan(20);
}, 60_000);

it("a dinner that has to be late is over when the kitchen closes", () => {
  // Jo can't make it before 9:15 pm, when a dinner of two hours would end at 11:15.
  const made = madeUp(50_101);
  expect(made.day.things.find(({ title }) => title === "Dinner with Jo")?.start).toBe(19.25 * 60);
  for (const { key } of TEMPERS) expect(referee(made, plan(made.day, key).day), key).toEqual([]);
});

it("whoever is only in a call is not sent to the shop, also when a planner looks for more help", () => {
  const made = madeUp(900_336),
    sam = made.day.people.find(({ name }) => name === "Sam")!.key;
  expect(made.day.things.filter((t) => t.with.includes(sam)).map(({ place }) => place)).toEqual(["online"]);
  const more = further(
    made.day,
    temperOf("ask"),
    TEMPERS.map(({ key }) => plan(made.day, key).day),
  );
  expect(more?.day.things.filter(({ doer }) => doer === sam) ?? []).toEqual([]);
});
