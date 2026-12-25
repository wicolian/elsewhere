import { expect, it } from "vitest";
import { plan, problems } from "../../src/index.ts";
import { anyDayThatWorks } from "../brute.ts";
import { someDay } from "../days.ts";

/** 1200 small days, because trying everything on a big one takes forever. Four files with 300 each run at the same time. */
export function noWayMeansNoWay(quarter: number) {
  it("when it says there is no way, trying everything finds none either", () => {
    let hard = 0,
      hopeless = 0;
    for (let seed = quarter; seed < 1200; seed += 4) {
      const day = someDay(seed, { things: 3, step: 30, hours: 4, sane: true });
      if (!day.things.some((t) => t.firm.includes("today"))) continue;
      hard++;
      if (!problems(plan(day, "ask").day, day).length) continue;
      hopeless++;
      expect(anyDayThatWorks(day, 30), `day ${seed}`).toBeNull();
    }
    expect(hard).toBeGreaterThan(100);
    expect(hopeless).toBeGreaterThan(0);
  }, 90_000);
}
