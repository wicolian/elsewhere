import { expect, it } from "vitest";
import { plan, TEMPERS } from "../src/index.ts";
import type { Day, TemperKey, Thing } from "../src/index.ts";
import { madeUp } from "../made-up/day.ts";
import { referee } from "../made-up/referee.ts";

const partsOf = (day: Day, was: Thing) => day.things.filter((t) => t.key.split("~")[0] === was.key);
const isSame = (was: Thing, parts: Thing[]) =>
  parts.length === 1 && JSON.stringify(parts[0]) === JSON.stringify(was);
const yours = (day: Day) =>
  day.things
    .filter((t) => t.state === "on" && t.end > day.minute && (t.doer === "you" || t.with.includes("you")))
    .sort((a, b) => a.start - b.start);
const minutes = (things: Thing[]) => things.reduce((sum, t) => sum + t.end - t.start, 0);
/** What each helper does today that was yours. */
const load = (before: Day, day: Day) =>
  day.people.map((p) =>
    minutes(
      day.things.filter(
        (t) =>
          p.role !== "you" &&
          t.state === "on" &&
          t.doer === p.key &&
          before.things.find((w) => w.key === t.key.split("~")[0])!.doer === "you",
      ),
    ),
  );

const trip = (day: Day, a: Thing, b: Thing) =>
  a.place === "online" || b.place === "online" || a.where === b.where ? 0 : day.travel;

/** How well a day does what each name says, counted here once more by hand. More is better. */
const DOES: Record<TemperKey, (before: Day, day: Day) => number> = {
  ask: (before, day) => load(before, day).reduce((sum, m) => sum + m, 0),
  keep: () => 0,
  quiet: () => 0,
  big: (before, day) => -before.things.filter((t) => t.weight === 3 && !isSame(t, partsOf(day, t))).length,
  people: (before, day) =>
    before.things.filter(
      (t) =>
        partsOf(day, t).some((p) => p.state === "on") &&
        [t.doer, ...t.with].some((k) =>
          before.people.some((p) => p.key === k && p.side === "home" && ["adult", "child"].includes(p.role)),
        ),
    ).length,
  home: (_, day) => -yours(day).filter((t) => t.place !== "online" && t.where !== "Home").length,
  evening: (_, day) => -Math.max(17 * 60, ...yours(day).map((t) => t.end)),
  // Room is time to spare after everything, when you are where you have to be next, and time for yourself.
  room: (_, day) =>
    Math.min(
      60,
      ...yours(day).flatMap((a) =>
        yours(day)
          .filter((b) => b.start >= a.end)
          .map((b) => b.start - a.end - trip(day, a, b)),
      ),
    ) - minutes(yours(day)),
};

/** Changes that could go: without them the day still works, and the plan does what its name says just as well. */
function needless(before: Day, day: Day, key: TemperKey, works: (day: Day) => boolean): Day[] {
  return before.things
    .filter((was) => !isSame(was, partsOf(day, was)))
    .flatMap((was) => {
      const less = {
        ...day,
        things: day.things.flatMap((t) =>
          t.key === was.key ? [was] : t.key.split("~")[0] === was.key ? [] : [t],
        ),
      };
      const isWorse =
        DOES[key](before, less) < DOES[key](before, day) ||
        Math.max(...load(before, less)) > Math.max(...load(before, day));
      return isWorse || !works(less) ? [] : [less];
    });
}

/** In how many things two days differ. */
const differ = (before: Day, a: Day, b: Day) => {
  const end = (day: Day, was: Thing) =>
    partsOf(day, was)
      .map((t) => (t.state === "on" ? `${t.start} ${t.doer} ${t.where}` : "not today"))
      .sort()
      .join();
  return before.things.filter((was) => end(a, was) !== end(b, was)).length;
};

it("no plan holds a change that could go, unless that is what makes it different", () => {
  let small = 0,
    big = 0;
  for (let seed = 0; seed < 300; seed++) {
    const made = madeUp(seed),
      before = made.day,
      days = TEMPERS.map(({ key }) => plan(before, key).day);
    if (days.some((day) => referee(made, day).length)) continue;
    const isAlike = days.some((a, i) => days.some((b, j) => i < j && differ(before, a, b) < 2));
    if (isAlike) small++;
    else big++;
    for (const [i, { key }] of TEMPERS.entries())
      for (const less of needless(before, days[i]!, key, (day) => !referee(made, day).length)) {
        const others = days.filter((_, j) => j !== i);
        expect(
          !isAlike && others.some((other) => differ(before, less, other) < 2),
          `day ${seed}, ${key}: ${before.things.filter((t) => isSame(t, partsOf(less, t)) && !isSame(t, partsOf(days[i]!, t))).map((t) => t.title)}`,
        ).toBe(true);
      }
  }
  expect(small).toBeGreaterThan(50);
  expect(big).toBeGreaterThan(50);
}, 60_000);
