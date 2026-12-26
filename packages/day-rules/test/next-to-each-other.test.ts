import { expect, it } from "vitest";
import { applyShock, letters, measure, outdoing, plan, problems, SAMPLES, TEMPERS } from "../src/index.ts";
import type { Day, TemperKey } from "../src/index.ts";

/** What a person counts to see whether a name is true next to the other seven. Less is better. */
const COUNTED: Record<TemperKey, (before: Day, after: Day) => number> = {
  ask: (before, after) => (measure(before, after).takenOver ? 0 : 1),
  keep: (before, after) =>
    before.things.filter(
      ({ key, state }) =>
        state === "on" && !after.things.some((t) => t.key.split("~")[0] === key && t.state === "on"),
    ).length,
  big: (before, after) => measure(before, after).gaveUpBig,
  quiet: (before, after) => letters(before, after).filter(({ asks }) => asks).length,
  home: (before, after) => measure(before, after).trips,
  room: (before, after) => Math.max(0, 30 - measure(before, after).slack),
  evening: (before, after) => Math.max(0, measure(before, after).endsAt - 18 * 60),
  people: (before, after) => measure(before, after).letDown,
};

it("whatever the eight come back with, each can trade its plan for one that no other plan outdoes at its own name", () => {
  let traded = 0;
  for (const before of SAMPLES.flatMap((s) => s.shocks.map((shock) => applyShock(s.day, shock))))
    // Everybody has made somebody else's plan, as a model may.
    for (const wrong of [0, 1, 3, 6]) {
      const made = TEMPERS.map(({ key }, i) => ({
        key,
        day: plan(before, TEMPERS[(i + wrong) % TEMPERS.length]!.key).day,
      }));
      for (const one of made) {
        const way = outdoing(before, one, made);
        if (!way) continue;
        traded++;
        one.day = way.day;
      }
      for (const { key, day } of made) {
        expect(problems(day, before), `${key}: ${before.wrong}`).toEqual([]);
        for (const other of made)
          expect(
            COUNTED[key](before, day),
            `${key} next to ${other.key}: ${before.wrong}`,
          ).toBeLessThanOrEqual(COUNTED[key](before, other.day));
      }
    }
  expect(traded).toBeGreaterThan(20);
});
