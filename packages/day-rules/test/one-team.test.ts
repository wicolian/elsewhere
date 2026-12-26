// A team has a planner of its own, on the levers of everybody. Whoever is missing, every plan it offers has to work.
import { expect, test } from "vitest";
import { applyShock, isLate, isOut, mates, problems, pull, TEAM, TEAM_WAYS, teamPlan } from "../src/index.ts";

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
