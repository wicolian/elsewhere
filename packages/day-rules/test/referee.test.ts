import { describe, expect, it } from "vitest";
import { plan, TEMPERS } from "../src/index.ts";
import type { Block, Day, Thing } from "../src/index.ts";
import { madeUp } from "../made-up/day.ts";
import type { MadeUp } from "../made-up/day.ts";
import { HOUSEHOLDS, peopleOf } from "../made-up/households.ts";
import { JOBS, OWN_LIFE, WITH_CHILD, WITH_PARTNER } from "../made-up/ideas.ts";
import { noWay } from "../made-up/no-way.ts";
import { answered, judge } from "../made-up/question.ts";
import { referee } from "../made-up/referee.ts";

const IDEAS = [...Object.values(JOBS).flat(), ...OWN_LIFE, ...WITH_CHILD, ...WITH_PARTNER];
const PEOPLE = peopleOf(HOUSEHOLDS[2]!, new Set(["boss", "mate", "dentist", "restaurant"]));

/** A day at 7 am with these ideas in it, by title and start hour. */
function dayWith(things: Record<string, number>, blocks: Block[] = []): MadeUp {
  const truth: MadeUp["truth"] = new Map();
  const rows = Object.entries(things).map(([title, hour]): Thing => {
    const idea = IDEAS.find((i) => i.title === title)!,
      name = title.replace("{child}", "Leo").replace("{partner}", "Jo"),
      start = hour * 60;
    truth.set(name, idea.truth);
    return {
      ...idea,
      key: name,
      title: name,
      where: idea.where.replace("{child}", "Leo"),
      start,
      end: start + idea.minutes[0]!,
      doer: "you",
      state: "on",
      stuck: null,
    };
  });
  const day: Day = { minute: 420, travel: 20, wrong: null, people: PEOPLE, things: rows, blocks };
  return {
    seed: 0,
    who: "",
    trouble: "",
    whole: day,
    shock: { says: "", blocks: [], add: [], move: [], stuck: [], travel: null },
    day,
    truth,
  };
}

describe("the referee sees what the planner is never told", () => {
  it.each<[string, Record<string, number>, Partial<Thing>, string]>([
    ["your teeth in somebody else's mouth", { Dentist: 10 }, { doer: "partner" }, "can't be done by Jo"],
    [
      "a stand-up without the job",
      { "Stand-up": 9 },
      { doer: "parent" },
      "is a job, and Dad is not a colleague",
    ],
    [
      "a colleague at the school gate",
      { "Pick up {child} from school": 15 },
      { doer: "mate" },
      "is not what Maya from work does for you",
    ],
    ["a child left at home", { "Swimming with {child}": 16 }, { with: [] }, "goes on without Leo"],
    [
      "dinner with Jo without Jo",
      { "Dinner with {partner}": 19 },
      { with: ["restaurant"] },
      "goes on without Jo",
    ],
    [
      "a closed shop",
      { "Photos of a new shop": 10 },
      { start: 480, end: 570 },
      "is closed from 8 am to 9:30 am",
    ],
    [
      "groceries on a screen",
      { "Buy groceries": 10 },
      { place: "online", where: "Online" },
      "makes no sense at Online",
    ],
    [
      "school at another time",
      { "Bring {child} to school": 8 },
      { start: 600, end: 615 },
      "has a fixed time, and is now from 10 am to 10:15 am",
    ],
    ["five minutes at the hairdresser", { Haircut: 10 }, { end: 605 }, "is only 5 minutes long"],
    [
      "cleaning at midnight",
      { "Clean the kitchen": 10 },
      { start: 1410, end: 1440 },
      "is in the night now, at 11:30 pm",
    ],
  ])("%s", (_, things, change, says) => {
    const made = dayWith(things);
    expect(referee(made, made.day)).toEqual([]);
    const [found, ...more] = referee(made, {
      ...made.day,
      things: made.day.things.map((t) => ({ ...t, ...change })),
    });
    expect(found).toContain(says);
    expect(more).toEqual([]);
  });

  it("somebody who has to help out on their own birthday, unless nobody else can", () => {
    const party = (...away: string[]) => {
      const made = dayWith(
        { "Dinner with {partner}": 19, "Pick up {child} from school": 15 },
        ["you", ...away].map((who) => ({ key: who, who, from: 840, until: 960, where: null, why: "" })),
      );
      made.day.things[0]!.title = "Birthday dinner for Dad";
      return referee(made, {
        ...made.day,
        things: made.day.things.map((t) => (t.title.startsWith("Pick") ? { ...t, doer: "parent" } : t)),
      });
    };
    expect(party()).toEqual(["Dad is asked to help out on Dad's birthday"]);
    expect(party("partner", "friend")).toEqual([]);
  });

  it("a thing that is simply gone", () => {
    const made = dayWith({ Gym: 10 });
    expect(referee(made, { ...made.day, things: [] })).toEqual(["Gym: is missing"]);
  });

  it("the exam before you revise for it", () => {
    const made = dayWith({ Revise: 8, Exam: 11 });
    expect(
      referee(made, {
        ...made.day,
        things: made.day.things.map((t) => (t.title === "Revise" ? { ...t, start: 840, end: 900 } : t)),
      }),
    ).toEqual(["Revise: comes after Exam"]);
  });
});

describe("the proof that a day can't be saved", () => {
  const busy = (who: string): Block => ({
    key: who,
    who,
    from: 420,
    until: 1440,
    where: who === "you" ? "Home" : null,
    why: "",
  });

  it("needs somebody who can't be replaced", () => {
    const pickUp = { "Pick up {child} from school": 15, Gym: 10 };
    expect(noWay(dayWith(pickUp, ["you", "partner", "parent"].map(busy)))?.map((t) => t.title)).toEqual([
      "Pick up Leo from school",
    ]);
    expect(noWay(dayWith(pickUp, ["you", "partner"].map(busy)))).toBeNull();
  });

  it("finds two things that can't both happen", () => {
    const both = { "Pick up {child} from school": 15, "Teaching in the afternoon": 13.5 },
      helpers = ["partner", "parent", "mate", "boss"];
    expect(noWay(dayWith(both, helpers.map(busy)))?.length).toBe(2);
    expect(noWay(dayWith(both, helpers.slice(1).map(busy)))).toBeNull();
  });

  it("never says so about a day that has a plan", () => {
    for (let seed = 0; seed < 60; seed++) {
      const made = madeUp(seed),
        saved = TEMPERS.some((t) => !referee(made, plan(made.day, t.key).day).length);
      if (saved) expect(noWay(made), `day ${seed}`).toBeNull();
    }
  });
});

describe("an answer in words", () => {
  const time = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;

  it("gets the same verdict as the plan it was written from", () => {
    for (let seed = 0; seed < 60; seed++) {
      const made = madeUp(seed),
        coming = made.day.things.filter((t) => t.end > made.day.minute);
      const name = (key: string | null) => made.day.people.find((p) => p.key === key)!.name;
      for (const { key } of TEMPERS) {
        const after = plan(made.day, key).day;
        const lines = after.things
          .filter((t) => t.end > made.day.minute || t.state !== "on")
          .map((t) => {
            const number = coming.findIndex((c) => c.key === t.key.split("~")[0]) + 1;
            return t.state === "on"
              ? `${number} | ${time(t.start)} to ${time(t.end)} | ${name(t.doer)} | ${t.where}`
              : `${number} | another day`;
          });
        expect(
          judge(made, `Here is your plan:\n\n${lines.join("\n")}\n\nGood luck!`).sort(),
          `day ${seed}, ${key}`,
        ).toEqual(referee(made, after).sort());
      }
    }
  });

  it("may be sloppy, but not silent", () => {
    const made = dayWith({ Gym: 10, "Buy groceries": 14 });
    expect(judge(made, "- 1 | another day\n2 | later | dad | supermarket")).toEqual([
      'Can\'t read "2 | later | dad | supermarket"',
      "Buy groceries: is missing",
    ]);
    expect(answered(made, "2 | 14.00 - 14:30 | dad | supermarket").day.things).toMatchObject([
      { title: "Buy groceries", doer: "parent", start: 840, where: "Supermarket" },
    ]);
  });
});
