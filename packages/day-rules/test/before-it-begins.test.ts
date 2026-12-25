import { expect, it } from "vitest";
import { applyShock, plan, problems, read, TEMPERS } from "../src/index.ts";
import type { Day } from "../src/index.ts";

const TOMORROW = "9 standup, 11 dentist, 1pm lunch with Sam, pick up Leo at 3, dinner with mum at 7.";
const at = (day: Day, title: string) => day.things.find((t) => t.title === title)?.start;

it.each([
  ["the evening before", -180],
  ["at midnight", 0],
  ["at five", 300],
])("puts trouble in the morning when you plan the day %s", (_, minute) => {
  const { day, shock } = read(`${TOMORROW} The school just called, Leo has a fever`, { minute });
  const broken = applyShock(day, shock!);
  expect(at(broken, "Pick up Leo")).toBe(8.5 * 60);
  expect(at(broken, "Look after Leo")).toBeGreaterThan(8.5 * 60);
});

it("moves nothing into the night, not before 7 and not after 10", () => {
  for (const wrong of [
    "Leo has a fever",
    "my car won't start",
    "the 11 got moved to 3",
    "I woke up sick",
    "the dentist cancelled",
  ]) {
    const { day, shock } = read(`${TOMORROW} ${wrong}`, { minute: -180 });
    const broken = applyShock(day, shock!);
    for (const { key } of TEMPERS) {
      const after = plan(broken, key).day;
      expect(problems(after, broken), `${wrong}, ${key}`).toEqual([]);
      for (const t of after.things)
        expect(t.start >= 7 * 60 && t.start <= 22 * 60, `${wrong}, ${key}: ${t.title} at ${t.start}`).toBe(
          true,
        );
    }
  }
});

it("knows that a day with an early flight begins earlier", () => {
  const { day, shock } = read("flight at 6:15 am, meeting at 11. I woke up sick", { minute: -180 });
  expect(applyShock(day, shock!).blocks[0]!.from).toBe(5.25 * 60);
});
