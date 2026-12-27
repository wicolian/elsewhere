// What they say in plain words is read by rules, and no model is asked.
import { expect, test } from "vitest";
import { SAMPLES } from "day-rules";
import { isKept } from "./plain";

test("whoever wants to keep a thing at the hour it has gets no 'I can't'", () => {
  const { day } = SAMPLES.find(({ key }) => key === "parent")!;
  const off = { ...day, things: day.things.map((one) => ({ ...one, state: "off" as const })) };
  expect(isKept(day, "Please keep the dentist at 10.")).toBe(true);
  expect(isKept(day, "Please keep the dentist at 11.")).toBe(false);
  expect(isKept(day, "Move the dentist to 10")).toBe(false);
  expect(isKept(off, "Please keep the dentist at 10.")).toBe(false);
});
