// What a planner says for a plan on a day that somebody typed, once they have moved something in it themselves.
import type { Day, Thing } from "day-rules";
import { expect, it } from "vitest";
import { pitch } from "./pitch";

const dentist: Thing = {
  ...{ key: "dentist", title: "Dentist", start: 11 * 60, end: 12 * 60, doer: "you", with: [], weight: 2 },
  ...{
    place: "clinic",
    where: "Clinic",
    firm: [],
    light: false,
    state: "on",
    stuck: "Nobody has your daughter.",
  },
};
const day: Day = {
  ...{ minute: 0, travel: 20, wrong: null, blocks: [], things: [dentist] },
  people: [{ key: "you", name: "You", role: "you", side: "home", ink: 0 }],
  friend: { problem: "Nobody has your daughter at 11.", plans: [], facts: [] },
};
const at = (start: number): Day => ({
  ...day,
  things: [
    {
      ...{ ...dentist, start, end: start + 60, stuck: null },
      ...{ told: "Go at noon.", way: { says: "The dentist sees you at noon.", open: null } },
    },
  ],
});
const made = { changes: [{ thing: "dentist" }], letters: [], untrue: null };

it("speaks of the plan while it is its own, and afterwards says what you made of it", () => {
  expect(pitch("big", day, at(12 * 60), made)).toBe("The dentist sees you at noon.");
  const yours: Day = { ...day, things: [{ ...dentist, start: 16 * 60, end: 17 * 60, stuck: null }] };
  expect(pitch("big", day, yours, made)).toBe("The dentist moves to 4 pm.");
});
