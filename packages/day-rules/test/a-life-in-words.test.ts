// Whole days the way people type them, with what a model wrote down of them. It is right word for word and still not how a day works:
// a sick childminder is not who needs looking after, and a cafe does not move to the evening.
import { expect, it } from "vitest";
import { amiss, applyShock, asPlanned, nameOf, plan, problems, read, settle, TEMPERS } from "../src/index.ts";
import type { Day, Told, ToldNews, ToldThing } from "../src/index.ts";

const EMPTY = { ...read("", { minute: 8 * 60 }).day, minute: -1 };
const thing = (said: string, title: string, more: Partial<ToldThing> = {}): ToldThing => ({
  ...{ key: title, said, title, place: "other" },
  ...more,
});
const news = (what: ToldNews["what"], said: string, more: Partial<ToldNews> = {}): ToldNews => ({
  ...{ what, said, why: said },
  ...more,
});
/** The day it becomes, at six in the morning. */
function dayOf(text: string, given: Partial<Told>): Day {
  const told = asPlanned(EMPTY, text, { people: [], things: [], news: [], questions: [], ...given }, false);
  const { people, things, travel, shock } = settle(EMPTY, text, told, amiss(EMPTY, text, told, false), false);
  const day = {
    ...EMPTY,
    people: [...EMPTY.people, ...people],
    things: [...EMPTY.things, ...things],
    travel: travel ?? EMPTY.travel,
  };
  return { ...(shock ? applyShock(day, shock) : day), minute: 6 * 60 };
}
const find = (day: Day, title: RegExp) => day.things.find((one) => title.test(one.title));

it("has the children looked after when the childminder is ill, and not the childminder", () => {
  const day = dayOf("first lesson 8:45 to 3, childminder is sick", {
    people: [{ name: "childminder", role: "adult", side: "home" }],
    things: [thing("first lesson 8:45 to 3", "Lessons", { place: "school", start: "08:45", end: "15:00" })],
    news: [news("minding", "childminder is sick", { with: ["childminder"] })],
  });
  const minding = find(day, /look after/i)!;
  expect(minding.with.map((who) => nameOf(day, who))).not.toContain("Your childminder");
  expect(minding.title).toMatch(/kids/i);
  expect(problems(day).length).toBeGreaterThan(0);
});

it("closes your own cafe early for the football final, and never opens it in the evening instead", () => {
  const text = "i run a small cafe. open 8 to 4. my boy has a football final at 3.30, cant move";
  const day = dayOf(text, {
    people: [{ name: "my boy", role: "child", side: "home" }],
    things: [
      thing("open 8 to 4", "Open the cafe", { place: "work", where: "cafe", start: "08:00", end: "16:00" }),
      thing("my boy has a football final at 3.30, cant move", "My boy's football final", {
        ...{ start: "15:30", with: ["my boy"], fixed: true },
      }),
    ],
  });
  expect(problems(day)).toHaveLength(1);
  const cafes = TEMPERS.map(({ key }) => find(plan(day, key).day, /cafe/)!).filter(
    ({ state }) => state === "on",
  );
  expect(cafes.length).toBeGreaterThan(0);
  for (const cafe of cafes) {
    expect(cafe.start).toBe(8 * 60);
    expect(cafe.end).toBeLessThanOrEqual(15.5 * 60);
  }
});

it("waits for the power to be back before the demo, instead of having it sooner in the dark", () => {
  const day = dayOf("demo to the CEO 11, power cut in my building till 1", {
    people: [{ name: "CEO", role: "adult", side: "work" }],
    things: [
      thing("demo to the CEO 11", "Demo to the CEO", { place: "home", start: "11:00", with: ["CEO"] }),
    ],
    news: [
      news("off", "power cut in my building till 1", {
        ...{ things: ["Demo to the CEO"], until: "13:00", place: "home" },
      }),
    ],
  });
  expect(problems(day)).not.toHaveLength(0);
  for (const { key } of TEMPERS) {
    const { state, start } = find(plan(day, key).day, /demo/i)!;
    if (state === "on") expect(start).toBeGreaterThanOrEqual(13 * 60);
  }
});

it("takes the school fair as it is when the face painter cancels, and a tractor for no car", () => {
  const day = dayOf("school fair 11 to 3, face painter cancelled, tractor wont start", {
    people: [{ name: "face painter", role: "adult", side: "work" }],
    things: [thing("school fair 11 to 3", "School fair", { place: "school", start: "11:00", end: "15:00" })],
    news: [
      news("off", "face painter cancelled", { things: ["School fair"] }),
      news("noRide", "tractor wont start", { things: ["School fair"] }),
    ],
  });
  expect(problems(day)).toEqual([]);
});

it("collects the cake before the shop shuts", () => {
  const day = dayOf("collect cake 11, the cake shop is closing at 10 today", {
    things: [thing("collect cake 11", "Collect cake", { place: "shop", start: "11:00" })],
    news: [
      news("newTime", "the cake shop is closing at 10 today", { things: ["Collect cake"], until: "10:00" }),
    ],
  });
  expect(find(day, /cake/)!.end).toBe(10 * 60);
});

it("reads 'shift 7 till 11, then the health visitor' as a morning, whatever half of the day was written down", () => {
  const day = dayOf("shift 7 till 11 then health visitor coming 1130", {
    things: [
      thing("shift 7 till 11", "Shift", { place: "work", start: "07:00", end: "23:00" }),
      thing("health visitor coming 1130", "Health visitor", { place: "home", start: "11:30" }),
    ],
  });
  expect(find(day, /shift/i)!.end).toBe(11 * 60);
  expect(problems(day)).toEqual([]);
});

it("has a barber working, and never over a screen or in somebody else's chair", () => {
  const text = "Barber. booked 10 to 6. lunch with my dad at 1";
  const day = dayOf(text, {
    people: [{ name: "Dad", role: "adult", side: "home" }],
    things: [
      thing("booked 10 to 6", "Barber", { start: "10:00", end: "18:00" }),
      thing("lunch with my dad at 1", "Lunch with Dad", { place: "food", start: "13:00", with: ["Dad"] }),
    ],
  });
  const works = day.things.filter(({ place }) => place === "work");
  expect(works.length).toBeGreaterThan(0);
  const plans = TEMPERS.flatMap(({ key }) => plan(day, key).day.things);
  expect(plans.filter(({ title, place }) => /barber/i.test(title) && place === "online")).toEqual([]);
});

it("does not have the CEO do the stand-up, or the examiner fetch your mum", () => {
  const day = dayOf(
    "standup 9:30, demo to the CEO 9:40, examiner's train is late, pick up mum at the airport 9:30",
    {
      people: [
        { name: "CEO", role: "adult", side: "work" },
        { name: "Mum", role: "adult", side: "home" },
      ],
      things: [
        thing("standup 9:30", "Standup", { place: "work", start: "09:30" }),
        thing("demo to the CEO 9:40", "Demo to the CEO", { place: "work", start: "09:40", with: ["CEO"] }),
        thing("pick up mum at the airport 9:30", "Pick up Mum from the airport", {
          ...{ place: "airport", start: "09:30", with: ["Mum"] },
        }),
      ],
      news: [news("cannot", "examiner's train is late", { who: "examiner" })],
    },
  );
  expect(problems(day).length).toBeGreaterThan(0);
  const doers = TEMPERS.flatMap(({ key }) => {
    const { day: now } = plan(day, key);
    return now.things.map(({ doer }) => nameOf(now, doer));
  });
  expect(doers.filter((name) => /ceo|examiner/i.test(name))).toEqual([]);
});

it("does not put 'anytime' or 'across town' in the name of a thing", () => {
  const { day } = read("collect my mum from hospital anytime after 2, lunch with Sarah 12.30 across town", {
    minute: 8 * 60,
  });
  expect(day.things.map(({ title }) => title).sort()).toEqual([
    "Collect Mum from hospital",
    "Lunch with Sarah",
  ]);
});
