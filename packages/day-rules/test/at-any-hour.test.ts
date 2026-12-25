import { expect, it } from "vitest";
import { applyShock, clock, plan, read, TEMPERS } from "../src/index.ts";

const DAY = "9 standup, 11 dentist, lunch with Sam at 1, pick up Leo from school at 3. ";
/** Half past midnight, five past one, ten to six, ten past one in the afternoon, and half past ten in the evening. */
const NIGHT_AND_DAY = [30, 65, 350, 790, 1350],
  BEFORE_BREAKFAST = [30, 65, 350];
/** The hours that this person can't help, from breakfast on. */
const busyHours = (text: string, name: string, minute: number) => {
  const { day, shock } = read(DAY + text, { minute });
  const who = day.people.find((p) => p.name.includes(name))!.key;
  return [...day.blocks, ...(shock?.blocks ?? [])]
    .filter((b) => b.who === who && b.until > 480)
    .map((b) => `${clock(Math.max(b.from, 480))} to ${clock(b.until)}`);
};

it("somebody who can help after 2 can help in the afternoon, whatever time you type it", () => {
  for (const minute of BEFORE_BREAKFAST) {
    expect(busyHours("My sister Kim can help after 2", "Kim", minute), clock(minute)).toEqual([
      "8 am to 2 pm",
    ]);
    expect(busyHours("My sister Kim is free from 2", "Kim", minute), clock(minute)).toEqual(["8 am to 2 pm"]);
    expect(busyHours("My sister Kim can help until 4", "Kim", minute), clock(minute)).toEqual([
      "4 pm to midnight",
    ]);
    expect(busyHours("My sister Kim is free between 2 and 5", "Kim", minute), clock(minute)).toEqual([
      "8 am to 2 pm",
      "5 pm to midnight",
    ]);
    expect(busyHours("My sister Kim can help after 6", "Kim", minute), clock(minute)).toEqual([
      "8 am to 6 pm",
    ]);
    // What the words say still counts.
    expect(busyHours("My sister Kim can help from 9 to 11", "Kim", minute), clock(minute)).toEqual([
      "8 am to 9 am",
      "11 am to midnight",
    ]);
    expect(busyHours("My sister Kim can help until 6am", "Kim", minute), clock(minute)).toEqual([
      "8 am to midnight",
    ]);
  }
});

it("so at night no plan asks her at 8 in the morning", () => {
  for (const minute of BEFORE_BREAKFAST) {
    const { day, shock } = read(`${DAY}Leo has a fever. My sister Kim can help after 2`, { minute }),
      ill = applyShock(day, shock!);
    const kim = day.people.find((p) => p.name === "Kim")!.key;
    for (const { key } of TEMPERS)
      for (const t of plan(ill, key).day.things)
        if (t.state === "on" && t.doer === kim)
          expect(t.start, `${clock(minute)} ${key} ${t.title}`).toBeGreaterThanOrEqual(14 * 60);
  }
});

it("a bare hour in a day or in bad news does not become the night either", () => {
  for (const minute of NIGHT_AND_DAY) {
    const visit = read("visit Rob at 2, see the caretaker at 4", { minute }).day.things.map((t) =>
      clock(t.start),
    );
    expect(visit, clock(minute)).toEqual(["2 pm", "4 pm"]);
    const moved = read(`${DAY}Lunch moved to 2`, { minute }).shock?.move[0]?.start;
    if (moved !== undefined) expect(clock(moved), clock(minute)).toBe("2 pm");
  }
});

it("a check-in before a morning flight is in the morning, and one at the hotel is not", () => {
  const hours = (text: string) => read(text, { minute: 300 }).day.things.map((t) => clock(t.start));
  expect(hours("check-in 7:30, flight to Rome 9:30-11:30, lunch at 1")).toEqual([
    "7:30 am",
    "9:30 am",
    "1 pm",
  ]);
  expect(hours("flight to Rome 9:30-11:30, check-in at 3")).toEqual(["9:30 am", "3 pm"]);
});

it("the dentist who moves to 8 before it is 8 is not there in the evening", () => {
  expect(
    read(`${DAY}The dentist moved to 8`, { minute: 400 }).shock?.move.map((m) => clock(m.start)),
  ).toEqual(["8 am"]);
});
