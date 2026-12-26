// "At 3", told to a planner: it may say "Done" only when something starts then.
import { expect, it } from "vitest";
import { hourNotIn, pull, SAMPLES } from "../src/index.ts";

const { day } = SAMPLES.find(({ key }) => key === "parent")!;

it.each([
  ["Can the dentist be at 3?", "3 pm"],
  ["4:30 please", "4:30 pm"],
  ["Lunch at 2", "2 pm"],
  // The dentist is at 10 already.
  ["Keep the dentist at 10", null],
  ["Can Maya do the pitch?", null],
  // An end is no start.
  ["Home by 5", null],
])("%s", (text, hour) => expect(hourNotIn(day, text)).toBe(hour));

it("the hour is there once the dentist is moved to it", () => {
  const moved = pull(day, "move", { thing: "dentist", start: 15 * 60 }).day;
  expect(hourNotIn(moved, "Can the dentist be at 3?")).toBe(null);
});
