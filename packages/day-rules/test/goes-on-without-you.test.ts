import { expect, it } from "vitest";
import { applyShock, changes, letters, plan, problems, pull, read, TEMPERS, toTell } from "../src/index.ts";
import type { Day, Thing } from "../src/index.ts";

const typed = (text: string) => {
  const { day, shock } = read(text, { minute: 400 });
  return shock ? applyShock(day, shock) : day;
};
const find = (day: Day, title: RegExp): Thing => day.things.find((t) => title.test(t.title))!;

const EVENTS = [
  "Ella's birthday party",
  "Kim's wedding",
  "the funeral",
  "a concert",
  "the school play",
  "a football match",
  "Leo's recital",
];

it("no plan moves somebody else's event, puts it off, or holds it at your home: you are there, or you miss it", () => {
  for (const event of EVENTS) {
    const day = typed(
      `breakfast w/ the boss 8am, train to London at 9:45, client meeting 12:30, train back 17:10, ${event} 7pm. trains are on strike`,
    );
    const was = day.things.find((t) => t.start === 19 * 60)!;
    for (const { key } of TEMPERS) {
      const now = plan(day, key).day.things.find((t) => t.key === was.key)!;
      expect({ ...now, state: "on" }, `${event} ${key}`).toEqual(was);
      expect(now.state, `${event} ${key}`).not.toBe("later");
    }
  }
});

it("a party you leave out is one you miss, and the hosts hear that you can't come", () => {
  const day = typed("lunch with Sam at 1, Ella's birthday party at 7pm"),
    party = find(day, /party/i).key;
  const { day: after, says } = pull(day, "drop", { thing: party });
  expect(says).toBe("You miss Ella's birthday party.");
  expect(
    [...letters(day, after).map((l) => l.text), ...toTell(day, after).map((t) => t.says)].join(" "),
  ).toMatch(/can't make (?:your|Ella's) birthday party today/);
  expect(() => pull(day, "later", { thing: party })).toThrow(/goes on without you/);
});

it("your own dinner for somebody's birthday is still yours to move", () => {
  const day = typed("Birthday dinner for Jo at 7pm"),
    dinner = find(day, /dinner/i).key;
  expect(changes(day, pull(day, "later", { thing: dinner }).day).map((c) => c.says)).toEqual([
    "The birthday dinner for Jo waits for another day.",
  ]);
  expect(problems(pull(day, "move", { thing: dinner, start: 18 * 60 }).day, day)).toEqual([]);
});
