import { describe, expect, it } from "vitest";
import {
  applyShock,
  changes,
  clock,
  letters,
  measure,
  plan,
  problems,
  promise,
  pull,
  read,
  SAMPLES,
  TEMPERS,
  toTell,
  truer,
  untrue,
} from "../src/index.ts";
import type { Day, TemperKey, Thing } from "../src/index.ts";
import { madeUp } from "../made-up/day.ts";

const broken = (text: string, minute = 420): Day => {
  const { day, shock } = read(text, { minute });
  return applyShock(day, shock!);
};
const find = (day: Day, title: RegExp) => day.things.find((t) => title.test(t.title))!;
const rows = (day: Day, was: Thing) =>
  day.things.filter((t) => t.key.split("~")[0] === was.key && t.state === "on");

/** What each name promises, worked out here once more, from nothing but the two days. */
const KEPT: Record<TemperKey, (before: Day, after: Day) => boolean> = {
  ask: (before, after) =>
    after.things.some(
      (t) =>
        t.state === "on" &&
        t.doer !== "you" &&
        before.things.find((w) => w.key === t.key.split("~")[0])!.doer !== t.doer,
    ),
  keep: (before, after) => open(before).every((t) => rows(after, t).length > 0),
  big: (before, after) =>
    open(before)
      .filter((t) => t.weight === 3)
      .every((t) => rows(after, t).length > 0 && rows(after, t).every((r) => r.doer === t.doer)),
  people: (before, after) =>
    open(before)
      .filter((t) =>
        [t.doer, ...t.with].some((k) =>
          before.people.some(
            (p) => p.key === k && p.side === "home" && (p.role === "adult" || p.role === "child"),
          ),
        ),
      )
      .every((t) => rows(after, t).length > 0),
  home: (_, after) => yours(after).every((t) => t.place === "online" || t.where === "Home"),
  evening: (_, after) => yours(after).every((t) => t.end <= 18 * 60),
  quiet: (before, after) =>
    TEMPERS.every(({ key }) => heard(before, plan(before, key).day) >= heard(before, after)),
  room: (before, after) => measure(before, after).slack >= 30,
};
const open = (day: Day) => day.things.filter((t) => t.state === "on" && t.end > day.minute);
const yours = (day: Day) => open(day).filter((t) => t.doer === "you" || t.with.includes("you"));
const heard = (before: Day, after: Day) =>
  letters(before, after).length + new Set(toTell(before, after).map((t) => t.who)).size;

it("a plan does what its name says, or one plain sentence says why not", () => {
  const days = [
    ...SAMPLES.flatMap((s) => s.shocks.map((shock) => applyShock(s.day, shock))),
    ...Array.from({ length: 40 }, (_, i) => madeUp(i).day),
  ];
  for (const before of days)
    for (const { key } of TEMPERS) {
      const after = plan(before, key).day,
        says = promise(key, before, after);
      if (after.things.every((t) => before.things.includes(t)) || problems(after, before).length) continue;
      if (says === null) expect(KEPT[key](before, after), `${key}: ${before.wrong}`).toBe(true);
      else expect(says, key).toMatch(/^[A-Z][^.]*\.$/);
    }
});

it("no plan that works needs fewer messages than the one that is called that", () => {
  const days = [
    ...SAMPLES.flatMap((s) => s.shocks.map((shock) => applyShock(s.day, shock))),
    ...Array.from({ length: 60 }, (_, i) => madeUp(i).day),
  ];
  for (const before of days) {
    const count = (key: TemperKey) => letters(before, plan(before, key).day).length;
    const works = TEMPERS.filter(({ key }) => !problems(plan(before, key).day, before).length);
    if (works.length)
      expect(count("quiet"), before.wrong!).toBeLessThanOrEqual(
        Math.min(...works.map(({ key }) => count(key))),
      );
  }
});

it("says that there was no other way only when there was none", () => {
  const sick = broken("9 standup, 12 lunch with Sam, 6pm flight to Rome. I woke up sick.");
  expect(promise("big", sick, plan(sick, "big").day)).toBe(
    "The flight to Rome can't happen today, whatever you do.",
  );
  const car = broken("10 meeting, 12 big pitch, 3 dentist. The car won't start."),
    pitch = find(car, /pitch/i);
  expect(promise("big", car, plan(car, "big").day)).toBeNull();
  expect(promise("big", car, pull(car, "later", { thing: pitch.key }).day)).toBe(
    "This plan gives up the big pitch.",
  );
});

it("helps somebody else's plan until it does what the name says, and nearly always gets there", () => {
  let missed = 0,
    helped = 0;
  for (const before of SAMPLES.flatMap((s) => s.shocks.map((shock) => applyShock(s.day, shock))))
    for (const [i, temper] of TEMPERS.entries()) {
      const other = plan(before, TEMPERS[(i + 3) % TEMPERS.length]!.key).day;
      if (problems(other, before).length || !untrue(before, other, temper)) continue;
      missed++;
      const pulls = truer(before, other, temper);
      if (!pulls) continue;
      helped++;
      const after = pulls.reduce((day, { name, args }) => pull(day, name, args).day, other);
      expect(problems(after, before), `${temper.key}: ${before.wrong}`).toEqual([]);
      expect(KEPT[temper.key](before, after), `${temper.key}: ${before.wrong}`).toBe(true);
    }
  expect(missed).toBeGreaterThan(20);
  expect(helped / missed).toBeGreaterThan(0.8);
});

describe("who has to hear it, also when there is nobody to write to", () => {
  const day = broken(
    "8:30 taking Mia to nursery, 10 client demo, 11 meeting with my boss, 1 write the report, dad is around. The car won't start.",
  );
  const told = (name: string, title: RegExp, args: object) =>
    toTell(day, pull(day, name, { thing: find(day, title).key, ...args }).day).map((t) => t.says);
  it("names the client", () =>
    expect(told("move", /demo/, { start: 14 * 60 })).toEqual([
      "Tell the client that the demo moves from 10 am to 2 pm.",
    ]));
  it("says all of it, when somebody else does it and at another time", () => {
    const office = broken(
        "9 standup with Tom from work, 10 client demo, 1 lunch with Dad. The car won't start.",
      ),
      demo = find(office, /demo/).key;
    const after = pull(pull(office, "hand", { thing: demo, to: "tom" }).day, "move", {
      thing: demo,
      start: 14 * 60,
    }).day;
    expect(toTell(office, after).map((t) => t.says)).toEqual([
      "Tell the client that Tom does the client demo instead of you, and that it moves from 10 am to 2 pm.",
    ]);
  });
  it("knows that somebody notices when you leave work", () => {
    const early = broken("9 to 3 work, pick up Mia from nursery at 4. Nursery closes at noon today.");
    expect(
      toTell(early, pull(early, "shorten", { thing: find(early, /work/i).key, minutes: 150 }).day).map(
        (t) => t.says,
      ),
    ).toEqual(["Tell whoever you work with that you leave work at 11:30 am."]);
  });
  it("says nothing twice: your boss gets a letter", () => expect(told("later", /boss/, {})).toEqual([]));
  it("says nothing twice: the client in the call with Bruno is Bruno", () => {
    const work = broken(
      "10 client call with Bruno, 2 pitch to the client with Maya, 5 dentist. I have a migraine.",
    );
    const says = (title: RegExp) =>
      toTell(work, pull(work, "later", { thing: find(work, title).key }).day).map((t) => t.who);
    expect(says(/Bruno/)).toEqual([]);
    expect(says(/Maya/)).toEqual(["the client"]);
  });
  it("knows that a report waits for nobody", () => expect(told("later", /report/, {})).toEqual([]));
});

describe("nobody is asked for a favour on their own day", () => {
  const helps = (day: Day, who: string) =>
    TEMPERS.filter(({ key }) =>
      plan(day, key).day.things.some(
        (t) =>
          t.state === "on" &&
          t.doer === who &&
          day.things.find((w) => w.key === t.key.split("~")[0])!.doer !== who,
      ),
    ).map((t) => t.key);
  it("not when somebody else can do it", () => {
    const parent = SAMPLES.find((s) => s.key === "parent")!;
    for (const shock of parent.shocks) {
      const day = applyShock(parent.day, shock);
      expect(helps(day, "jo"), shock.says).toEqual([]);
      expect(helps(day, "dad").length, shock.says).toBeGreaterThan(0);
    }
  });
  it("but a child at the school gate is worse than a birthday", () => {
    const day = broken("pick up Leo from school at 3, birthday dinner for Jo at 7. I woke up sick.");
    expect(helps(day, "jo")).toHaveLength(TEMPERS.length);
    for (const { key } of TEMPERS) expect(problems(plan(day, key).day, day)).toEqual([]);
  });
});

describe("the words other people receive", () => {
  const day = broken(
    "9 standup with Maya from work, 10 plumber, 11 meeting with my boss, 12 take the baby to the doctor, 1 lunch with Dad. The baby has a fever of 39.",
  );
  const letter = (name: string, title: RegExp, args: object, to: RegExp) => {
    const after = pull(day, name, { thing: find(day, title).key, ...args }).day;
    return letters(day, after).find((l) => to.test(day.people.find((p) => p.key === l.to)!.name))!.text;
  };
  it("work hears that your child is ill, and your dad hears all of it", () => {
    expect(letter("later", /boss/, {}, /boss/i)).toBe(
      "Hi. My child is ill. Can we do the meeting another day? Let me know.",
    );
    expect(letter("later", /lunch/i, {}, /dad/i)).toBe(
      "Hi Dad. The baby has a fever of 39. Can we do lunch another day? Let me know.",
    );
  });
  it("the plumber comes to you", () => {
    expect(letter("move", /plumber/i, { start: 15 * 60 }, /plumber/i)).toBe(
      "Hello. Could you come at 3 pm instead of 10 am today? Thank you.",
    );
    expect(letter("later", /plumber/i, {}, /plumber/i)).toContain("I can't be home at 10 am today.");
  });
  it("a letter says who comes and when, if both are new", () => {
    const both = (title: RegExp, to: RegExp, start: number) => {
      const thing = find(day, title).key,
        after = pull(pull(day, "hand", { thing, to: "dad" }).day, "move", { thing, start }).day;
      return letters(day, after).find((l) => to.test(l.to))!.text;
    };
    expect(both(/plumber/i, /plumber/, 15 * 60)).toBe(
      "Hello. Could you come at 3 pm instead of 10 am today? Dad will be home for you instead of me. Thank you.",
    );
    expect(both(/baby/, /doctor/, 15 * 60)).toBe(
      "Hello. Could Dad come at 3 pm instead of me at noon today? Thank you.",
    );
  });
  it("a name in the middle of a sentence is not shouted", () => {
    const { says } = pull(day, "hand", { thing: find(day, /baby/).key, to: "dad" });
    expect(says).toMatch(/^Dad takes the baby to the doctor/);
  });
});

it("a cancelled flight is a task for you, and never five minutes later", () => {
  const day = broken("10am call with investors, 2pm flight to Berlin. The flight got cancelled.");
  const flight = day.things.find((t) => t.title.startsWith("Flight"))!;
  expect(() => pull(day, "move", { thing: flight.key, start: flight.start + 30 })).toThrow(
    "Pick 3 pm or later, and look for one that really leaves then.",
  );
  const after = plan(day, "keep").day,
    now = after.things.find((t) => t.key === flight.key)!;
  expect(now.start - flight.start).toBeGreaterThanOrEqual(120);
  expect(toTell(day, after)).toEqual([
    {
      who: "the airline",
      thing: flight.key,
      says: `Look for a later flight to Berlin. This plan needs one at about ${clock(now.start)}.`,
    },
  ]);
});

it("nobody else is in your deep work, and the office hours are more than one", () => {
  const day = broken(
    "9 to 11 deep work, 1 to 2 office hours, 3pm faculty meeting. I woke up with a migraine.",
  );
  const later = day.things.reduce((d, t) => pull(d, "later", { thing: t.key }).day, day);
  expect(toTell(day, later).map((t) => t.says)).toEqual([
    "Tell your students that the office hours have to wait for another day.",
    "Tell the others in the faculty meeting that it has to wait for another day.",
  ]);
});

it("asks Mum the way you would, and whoever takes over does not come along with themselves", () => {
  const day = broken(
    "3pm pick up Leo with my wife, 4:30 take Mum to the hospital. I woke up with a migraine.",
  );
  const [fetch, hospital] = day.things,
    wife = day.people.find((p) => p.name === "Your wife")!;
  const after = pull(pull(day, "hand", { thing: fetch!.key, to: wife.key }).day, "later", {
    thing: hospital!.key,
  }).day;
  expect(changes(day, after).map((c) => c.says)).toEqual([
    "Your wife picks up Leo instead of you.",
    "Taking Mum to the hospital waits for another day.",
  ]);
  const said = Object.fromEntries(letters(day, after).map((l) => [l.to, l.text]));
  expect(said[wife.key]).toContain("Could you pick up Leo at 3 pm?");
  expect(said.mum).toContain("Can I take you to the hospital another day?");
});
