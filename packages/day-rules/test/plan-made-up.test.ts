import { expect, it } from "vitest";
import { plan, problems, TEMPERS } from "../src/index.ts";
import { someDay } from "./days.ts";

it("on 300 made up days every plan works, or no plan exists", () => {
  let hopeless = 0;
  for (let seed = 0; seed < 300; seed++) {
    const day = someDay(seed, { things: 7, sane: true });
    const left = TEMPERS.map((t) => plan(day, t.key)).filter((p) => problems(p.day, day).length);
    if (!left.length) continue;
    expect(left.length, `day ${seed}: some tempers found a way and others did not`).toBe(TEMPERS.length);
    hopeless++;
  }
  expect(hopeless).toBeLessThan(150);
});
