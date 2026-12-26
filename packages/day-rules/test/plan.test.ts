import { expect, it } from "vitest";
import { applyShock, measure, plan, problems, pull, read, SAMPLES, TEMPERS } from "../src/index.ts";
import type { Day } from "../src/index.ts";

const shocked = SAMPLES.flatMap((s) =>
  s.shocks.map((shock) => ({ name: `${s.key}, ${shock.key}`, day: applyShock(s.day, shock) })),
);
const outcome = (day: Day) =>
  day.things
    .map((t) => `${t.key} ${t.state} ${t.start} ${t.end} ${t.doer} ${t.where}`)
    .sort()
    .join("\n");
const eight = (day: Day) => TEMPERS.map((t) => plan(day, t.key));

it.each(shocked)("$name: eight plans, all of them work, no two alike", ({ day }) => {
  const plans = eight(day);
  for (const p of plans) expect(problems(p.day, day)).toEqual([]);
  for (const [i, a] of plans.entries()) {
    for (const b of plans.slice(i + 1)) {
      const differ = day.things.filter((was) => {
        const of = (d: Day) =>
          outcome({ ...d, things: d.things.filter((t) => t.key.split("~")[0] === was.key) });
        return of(a.day) !== of(b.day);
      });
      expect(
        differ.length,
        `${TEMPERS[i]!.name} and ${TEMPERS[plans.indexOf(b)]!.name}`,
      ).toBeGreaterThanOrEqual(2);
    }
  }
});

it.each(shocked)(
  "$name: the levers of a plan really make its day, and a copy of the day gets the same plan",
  ({ day }) => {
    const copy = structuredClone(day);
    for (const { key } of TEMPERS) {
      const { pulls, day: after } = plan(day, key);
      expect(outcome(pulls.reduce((d, p) => pull(d, p.name, p.args).day, day))).toBe(outcome(after));
      expect(plan(copy, key).pulls).toEqual(pulls);
    }
  },
);

it("every temper keeps its word on the front page", () => {
  const { day } = shocked[0]!;
  const by = Object.fromEntries(TEMPERS.map((t) => [t.key, measure(day, plan(day, t.key).day)]));
  const all = Object.values(by);
  const least = (of: (m: (typeof all)[number]) => number) => Math.min(...all.map(of));
  expect(by.keep!.kept).toBe(Math.max(...all.map((m) => m.kept)));
  expect(by.big!.keptBig).toBe(true);
  expect(by.big!.juggled).toBe(0);
  expect(by.quiet!.asks.length + by.quiet!.tells.length).toBe(least((m) => m.asks.length + m.tells.length));
  expect(by.home!.trips).toBe(least((m) => m.trips));
  expect(by.room!.slack).toBe(Math.max(...all.map((m) => m.slack)));
  expect(by.evening!.endsAt).toBe(least((m) => m.endsAt));
  expect(by.people!.work).toBe(least((m) => m.work));
});

it("a friend who is late for dinner has it later, as long as a kitchen is still open", () => {
  const late = (words: string) => {
    const { day, shock } = read(words, { minute: 8 * 60 }),
      broken = applyShock(day, shock!);
    return TEMPERS.filter(({ key }) => key !== "evening").map(({ key }) =>
      plan(broken, key).day.things.find(({ title }) => title.startsWith("Dinner"))!,
    );
  };
  for (const { state, start } of late("yoga at 6 pm, dinner with Noor at 7. Noor is stuck at work until 8"))
    expect([state, start]).toEqual(["on", 20.5 * 60]);
  for (const { state } of late("dinner with Noor at 8. Noor is stuck at work until 10"))
    expect(state).toBe("later");
});
