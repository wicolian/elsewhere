// What they say in plain words is read by rules, and no model is asked.
import { expect, test } from "vitest";
import { SAMPLES } from "day-rules";
import { isKept, isTaken } from "./plain";

test("whoever wants to keep a thing at the hour it has gets no 'I can't'", () => {
  const { day } = SAMPLES.find(({ key }) => key === "parent")!;
  const off = { ...day, things: day.things.map((one) => ({ ...one, state: "off" as const })) };
  expect(isKept(day, "Please keep the dentist at 10.")).toBe(true);
  expect(isKept(day, "Please keep the dentist at 11.")).toBe(false);
  expect(isKept(day, "Move the dentist to 10")).toBe(false);
  expect(isKept(off, "Please keep the dentist at 10.")).toBe(false);
});

test("whoever takes a taxi in this plan already hears so, and only then", () => {
  const { day } = SAMPLES.find(({ key }) => key === "parent")!;
  const by = (ride: string, stuck: string | null) => ({
    ...day,
    things: day.things.map((one) => (one.key === "dentist" ? { ...one, ride, stuck } : one)),
  });
  expect(isTaken(by("taxi", null), "I will take a taxi.")).toBe(true);
  expect(isTaken(by("taxi", null), "I’ll take a taxi to the airport")).toBe(false);
  expect(isTaken(by("taxi", "You have no car."), "I will take a taxi.")).toBe(false);
  expect(isTaken(by("bus", null), "I will take a taxi.")).toBe(false);
});
