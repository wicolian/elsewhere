// What people ask of all eight plans: "not Dad", "home by five", "lunch stays". A plan keeps it, or says that it can't.
import { expect, it } from "vitest";
import {
  applyShock,
  further,
  letters,
  plan,
  problems,
  pull,
  SAMPLES,
  TEMPERS,
  truer,
  unkept,
  ways,
  wishesIn,
  withoutWish,
  withWishes,
} from "../src/index.ts";
import type { Day, Wanted } from "../src/index.ts";

const broken = (sample: string, shock: string): Day => {
  const { day, shocks } = SAMPLES.find(({ key }) => key === sample)!;
  return applyShock(
    day,
    shocks.find(({ key }) => key === shock)!,
  );
};
const asking = (day: Day, ...all: Wanted[]): Day => ({
  ...day,
  wishes: all.map((one, i) => ({ key: `wish-${i}`, says: "", ...one })),
});
const eight = (day: Day) => TEMPERS.map(({ key }) => plan(day, key));
const ALL = ["time", "who", "place", "today"] as const;

const CAN_BE: [string, string, Wanted][] = [
  ["parent", "car", { kind: "spare", who: "dad" }],
  ["parent", "car", { kind: "home", from: 17 * 60 }],
  ["parent", "pitch", { kind: "free", from: 18 * 60, until: 24 * 60 }],
  ["parent", "car", { kind: "keep", thing: "lunch", what: [...ALL] }],
  ["photographer", "flight", { kind: "drive" }],
  ["photographer", "flight", { kind: "spare", who: "noor" }],
  ["student", "exam", { kind: "keep", thing: "flat", what: [...ALL] }],
];
it.each(CAN_BE)("%s, %s: all eight do what they were asked, %o", (sample, shock, wish) => {
  const day = broken(sample, shock),
    asked = asking(day, wish);
  // Without a word about it, some plan does otherwise.
  expect(eight(day).some((one) => unkept(asked, one.day).length > 0)).toBe(true);
  for (const one of eight(asked)) {
    expect(unkept(asked, one.day)).toEqual([]);
    expect(problems(one.day, asked)).toEqual([]);
  }
});

it("a wish that no plan can keep costs the day nothing, and every plan says which one it is", () => {
  const day = broken("parent", "fever"),
    asked = asking(day, { kind: "keep", thing: "swim", what: ["today"] }, { kind: "spare", who: "dad" });
  for (const { day: after } of eight(asked)) {
    expect(problems(after, asked)).toEqual([]);
    expect(unkept(asked, after)).toEqual([
      { wish: "wish-0", says: "Swimming with Leo does not happen. No plan can change that.", never: true },
    ]);
  }
});

it("two wishes that shut each other out: one is kept, and nobody hears that the other never could be", () => {
  const dinner: Wanted = { kind: "keep", thing: "dinner", what: [...ALL] },
    day = broken("parent", "car");
  for (const { day: after } of eight(asking(day, dinner)))
    expect(unkept(asking(day, dinner), after)).toEqual([]);
  const asked = asking(day, { kind: "home", from: 17 * 60 }, dinner);
  for (const { day: after } of eight(asked))
    expect(unkept(asked, after)).toEqual([
      {
        wish: "wish-1",
        says: "The birthday dinner for Jo is at home now. Not all of your wishes go together.",
        never: true,
      },
    ]);
});

it("with nothing broken, a wish is something to plan for", () => {
  const day = SAMPLES.find(({ key }) => key === "parent")!.day,
    asked = asking(day, { kind: "free", from: 18 * 60, until: 24 * 60 });
  expect(unkept(asked, asked)).toHaveLength(1);
  expect(unkept(asked, plan(asked, "keep").day)).toEqual([]);
});

it("nothing on the list for a model asks somebody they want to leave alone", () => {
  const day = asking(broken("parent", "car"), { kind: "spare", who: "dad" });
  const all = TEMPERS.flatMap((temper) => ways(day, day, temper).flatMap((one) => one.ways));
  expect(all.length).toBeGreaterThan(0);
  for (const { pulls } of all) {
    const after = pulls.reduce((now, { name, args }) => pull(now, name, args).day, day);
    expect(unkept(day, after)).toEqual([]);
  }
});

it("taken back, a wish leaves nothing behind", () => {
  const day = broken("parent", "car");
  for (const { key } of TEMPERS)
    expect(plan({ ...asking(day, CAN_BE[0]![2]), wishes: [] }, key).pulls).toEqual(plan(day, key).pulls);
});

it.each([
  ["Don't ask Dad.", ["Not Dad"], ""],
  ["I don't want to bother Dad", ["Not Dad"], ""],
  ["can we do it without Maya?", ["Not Maya"], ""],
  ["please don't move the dentist", ["The dentist stays"], ""],
  ["not Maya again and I'd rather not drive", ["Not Maya", "No driving"], ""],
  ["home by 5, whatever happens", ["Home by 5 pm"], ""],
  ["nothing after 6", ["Free from 6 pm"], ""],
  ["Maya is ill. The pitch can wait", ["The big pitch can wait"], "Maya is ill."],
  ["keep the dentist and leave Jo alone", ["The dentist still happens", "Not Jo"], ""],
  ["I want to keep swim with Leo", ["Swimming with Leo still happens"], ""],
  ["Maya is ill and I can't miss the dentist appointment", ["The dentist still happens"], "Maya is ill"],
  ["the dentist can't be moved", ["The dentist stays"], ""],
  ["not Maya and move the dentist to 4", ["Not Maya"], "move the dentist to 4"],
  // News, or nobody can know what it is about.
  ["Dad can't", [], "Dad can't"],
  ["not today", [], "not today"],
  ["lunch without Dad", [], "lunch without Dad"],
  ["the meeting can wait", [], "the meeting can wait"],
  ["home at 5 with Leo", [], "home at 5 with Leo"],
])("the rules hear %s", (text, says, left) => {
  const day = broken("parent", "car"),
    { wishes, rest } = wishesIn(day, text);
  expect((withWishes(day, wishes).wishes ?? []).map((one) => one.says)).toEqual(says);
  expect(rest.trim()).toBe(left);
});

it("the last thing said about something counts", () => {
  const day = broken("parent", "car");
  const say = (now: Day, text: string) => withWishes(now, wishesIn(now, text).wishes);
  const after = say(say(day, "lunch stays, home by 5"), "lunch can wait, home by 6");
  expect(after.wishes?.map(({ says }) => says)).toEqual(["Lunch with Dad can wait", "Home by 6 pm"]);
  expect(after.wishes!.reduce((now, { key }) => withoutWish(now, key), after)).toEqual(day);
});

it("a plan that has to be different, or truer to its name, still does what they asked", () => {
  let ways = 0;
  for (const [sample, shock, wish] of CAN_BE) {
    const asked = asking(broken(sample, shock), wish);
    for (const temper of TEMPERS) {
      const works = eight(asked).map(({ day }) => day);
      const other = further(asked, temper, works);
      const hint = truer(asked, plan(asked, temper.key).day, temper);
      const made = [
        ...(other ? [other.day] : []),
        ...(hint
          ? [hint.reduce((day, { name, args }) => pull(day, name, args).day, plan(asked, temper.key).day)]
          : []),
      ];
      ways += made.length;
      for (const day of made) {
        expect(unkept(asked, day)).toEqual([]);
        expect(problems(day, asked)).toEqual([]);
      }
    }
  }
  expect(ways).toBeGreaterThan(0);
});

it("whoever they no longer want to ask gives back what they only had as a favour, and keeps what is theirs", () => {
  const day = broken("parent", "fever");
  // The plan they kept: Jo looks after Leo while you are at the dentist. Then they think again.
  const kept = pull(pull(day, "hand", { thing: "care", to: "jo" }).day, "move", {
    thing: "dentist",
    start: 885,
  }).day;
  const asked = asking(kept, { kind: "spare", who: "jo" });
  expect(unkept(asked, asked).map((one) => one.says)).toEqual(["Jo looks after Leo."]);

  const jos = (one: Day) => one.things.filter(({ doer, state }) => doer === "jo" && state === "on");
  for (const one of eight(asked)) {
    expect(jos(one.day)).toEqual([]);
    expect(unkept(asked, one.day)).toEqual([]);
    expect(problems(one.day, asked)).toEqual([]);
  }

  // When nobody else can, every plan still works, and says who it counts on.
  const busy = (who: string, from: number, until: number) => ({
    ...{ key: `busy-${who}`, who, from, until, where: null, why: "Busy." },
  });
  const alone = {
    ...asked,
    blocks: [...asked.blocks, busy("you", 870, 930), busy("dad", 750, 1080), busy("maya", 750, 1080)],
  };
  for (const one of eight(alone)) {
    expect(problems(one.day, alone)).toEqual([]);
    expect(unkept(alone, one.day).map((left) => left.says)).toEqual([
      "Jo looks after Leo. No plan can change that.",
    ]);
  }

  // Care that was Jo's before anything broke is no favour.
  const own = { ...day, things: day.things.map((t) => (t.key === "care" ? { ...t, doer: "jo" } : t)) };
  expect(unkept(asking(own, { kind: "spare", who: "jo" }), own)).toEqual([]);
});

it("whoever they don't want to ask gets no question at all, not even about their own birthday", () => {
  const day = broken("parent", "fever"),
    spared: Wanted = { kind: "spare", who: "jo" };
  // Leo is ill at home, so dinner can't be where it was. It is off, and nobody asks Jo for another place, time or day.
  for (const asked of [
    asking(day, spared),
    asking(day, spared, { kind: "keep", thing: "dinner", what: [...ALL] }),
  ])
    for (const one of eight(asked)) {
      expect(problems(one.day, asked)).toEqual([]);
      expect(letters(asked, one.day).filter(({ to, asks }) => to === "jo" && asks)).toEqual([]);
    }

  // A model that asks Jo all the same hears that it could have done without.
  const asked = asking(day, spared);
  expect(unkept(asked, pull(asked, "atHome", { thing: "dinner" }).day)).toEqual([
    { wish: "wish-0", says: "Jo gets asked about the birthday dinner for Jo.", never: false },
  ]);
});

it("somebody who drives you is not at home meanwhile, and three wishes are looked at in a moment", () => {
  // Leo is ill, the pitch stays at the office and only Dad can drive there. Every turn that he could take with Leo ran into
  // that drive, and trying all of them took minutes: people saw "0 of 8 ready".
  const asked = asking(
    broken("parent", "fever"),
    { kind: "home", from: 17 * 60 },
    { kind: "drive" },
    { kind: "keep", thing: "pitch", what: ["place", "today"] },
  );
  const began = performance.now();
  for (const one of eight(asked)) {
    expect(problems(one.day, asked)).toEqual([]);
    expect(unkept(asked, one.day)).toEqual([]);
  }
  expect(performance.now() - began).toBeLessThan(20_000);
}, 30_000);
