import { expect, it } from "vitest";
import { applyShock, plan, problems, read, TEMPERS } from "../src/index.ts";
import type { Day, Shock } from "../src/index.ts";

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

const QUIET: Omit<Shock, "says"> = { blocks: [], add: [], move: [], stuck: [], travel: null };
it.each([
  ["the evening before", -180],
  ["before it begins", 480],
])("never plans you out of the work that they need you at, told %s", (_, minute) => {
  const { day } = read("Work 9 to 5, gym at 6, dinner with Sam at 7", { minute });
  const longer = day.things.map(({ key, start }) => ({ thing: key, start, end: 19 * 60 })).slice(0, 1);
  const broken = applyShock(day, { ...QUIET, says: "You have to stay at work until 7.", move: longer });
  // A child who has to be fetched in the middle of it is no reason to stay away from work either.
  const { day: withMia } = read("Work 9 to 5, pick up Mia from school at 3:30, dinner with Sam at 7", {
    minute,
  });
  const torn = applyShock(withMia, { ...QUIET, says: "You have to stay at work until 7.", move: longer });
  for (const { key } of TEMPERS)
    for (const one of [broken, torn]) {
      // And it is one long day of work, also when there was a gap in it for the school run.
      const work = plan(one, key).day.things.filter(({ title }) => title === "Work");
      expect(
        work.map(({ state, end }) => [state, end]),
        key,
      ).toEqual([["on", 19 * 60]]);
    }
});
