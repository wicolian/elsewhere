import { applyShock, SAMPLES } from "day-rules";
import { expect, test } from "vitest";
import { calendarFile } from "./ics";

// The other side is every calendar there is, and none of them says what it did not like.
test("a day becomes a file that a calendar can read", () => {
  const { day, shocks } = SAMPLES[0]!;
  const first = day.things.find((t) => t.doer === "you")!;
  const long = "Lunch, then cake; and a walk along the river with everybody who still has time for it ☀️";
  const broken = applyShock(day, shocks[0]!);
  const things = [
    { ...first, key: "long", title: long, start: 9 * 60, end: 10 * 60 + 15 },
    { ...first, key: "off", title: "Dropped", state: "off" as const },
    { ...first, key: "theirs", title: "Somebody else does this", doer: "dad", with: [] },
  ];
  const midnight = new Date(2026, 11, 26).getTime();
  const file = calendarFile("day1", { ...broken, things }, midnight, midnight);
  const lines = file.split("\r\n");
  expect(lines.every((line) => new TextEncoder().encode(line).length <= 75)).toBe(true);
  const whole = file.replace(/\r\n /g, "").split("\r\n");
  expect(whole.filter((line) => line === "BEGIN:VEVENT")).toHaveLength(1);
  expect(whole).toContain(
    "SUMMARY:Lunch\\, then cake\\; and a walk along the river with everybody who still has time for it ☀️",
  );
  const nine = new Date(2026, 11, 26, 9).toISOString().replace(/[-:]|\.\d+/g, "");
  expect(whole).toContain(`DTSTART:${nine}`);
  expect(whole).toContain("UID:day1-long@elsewhere.kelashik.in");
});
