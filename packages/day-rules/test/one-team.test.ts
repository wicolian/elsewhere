// A team has a planner of its own, on the levers of everybody. Whoever is missing, every plan it offers has to work.
import { expect, test } from "vitest";
import {
  applyShock,
  brokenIn,
  isLate,
  isOut,
  mates,
  problems,
  pull,
  TEAM,
  TEAM_WAYS,
  teamCost,
  teamMeasure,
  teamPlan,
} from "../src/index.ts";

const everybody = mates(TEAM.day).map(({ key }) => key);

test.each([
  ["out sick", isOut],
  ["late", isLate],
] as const)("whoever is %s, all eight plans work when the levers are pulled one by one", (_, happens) => {
  for (const who of everybody) {
    const broken = applyShock(TEAM.day, happens(TEAM.day, who));
    expect(problems(broken, broken), who).not.toEqual([]);
    for (const way of TEAM_WAYS) {
      let day = broken;
      for (const { name, args } of teamPlan(broken, way).pulls) day = pull(day, name, args).day;
      expect(problems(day, broken), `${who}, ${way}`).toEqual([]);
    }
  }
});

test("a plan is only called one stand-in when one person takes everything over", () => {
  const names = new Set<string>();
  for (const who of everybody) {
    const broken = applyShock(TEAM.day, isOut(TEAM.day, who));
    const { day } = teamPlan(broken, "one");
    const { name } = teamCost(broken, day, "one", teamMeasure(broken, day, 0, brokenIn(broken)));
    const had = new Map(broken.things.map(({ key, doer }) => [key.split("~")[0], doer]));
    const takers = new Set(
      day.things
        .filter(({ key, state, doer }) => state === "on" && doer !== had.get(key.split("~")[0]))
        .map(({ doer }) => doer),
    );
    expect(name === "One stand-in", `${who}: ${name}`).toBe(takers.size <= 1);
    names.add(name);
  }
  // Without Ana it takes two, and the plan says so.
  expect(names).toEqual(new Set(["One stand-in", "Needs two people"]));
});
