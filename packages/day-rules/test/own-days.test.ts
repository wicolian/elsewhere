// Days that people typed for themselves, and what went wrong with them: who was asked, what was hidden, and what was no trouble.
import { expect, it } from "vitest";
import { amiss, applyShock, hasDied, problems, read, settle, TEMPERS, plan } from "../src/index.ts";
import type { Day, Told, ToldNews, ToldThing } from "../src/index.ts";

const EMPTY: Day = read("", { minute: 480 }).day;
const thing = (said: string, title: string, more: Partial<ToldThing> = {}): ToldThing => ({
  ...{ key: title.toLowerCase().replaceAll(" ", "-"), said, title, place: "other" },
  ...more,
});
const somebody = (name: string, more: Partial<Told["people"][number]> = {}): Told["people"][number] => ({
  ...{ name, role: "adult", side: "home" },
  ...more,
});
const news = (what: ToldNews["what"], said: string, more: Partial<ToldNews> = {}): ToldNews => ({
  ...{ what, said, why: said },
  ...more,
});
function dayOf(text: string, given: Partial<Told>) {
  const told: Told = { people: [], things: [], news: [], questions: [], ...given };
  const all = settle(EMPTY, text, told, amiss(EMPTY, text, told, false), false);
  const day = {
    ...EMPTY,
    people: [...EMPTY.people, ...all.people],
    things: all.things,
    travel: all.travel ?? EMPTY.travel,
  };
  return { ...all, day: all.shock ? applyShock(day, all.shock) : day };
}
const stuckIn = (day: Day) => day.things.filter(({ stuck }) => stuck !== null).map(({ title }) => title);

it("asks nothing of whoever is ill, and nothing of a patient", () => {
  const text =
    "7:15 insulin for Mr Okafor, home visit at 9:30, mum is just out of hospital, my car is at the garage";
  const { day } = dayOf(text, {
    people: [somebody("Mr Okafor", { side: "work" }), somebody("mum", { helps: false })],
    things: [
      thing("7:15 insulin for Mr Okafor", "Give Mr Okafor insulin", {
        ...{ start: "07:15", place: "work", with: ["Mr Okafor"], fixed: true },
      }),
      thing("home visit at 9:30", "Home visit", { start: "09:30", place: "work" }),
    ],
    news: [news("noRide", "my car is at the garage", { things: ["give-mr-okafor-insulin", "home-visit"] })],
  });
  expect(stuckIn(day)).toContain("Home visit");
  for (const { key } of TEMPERS)
    for (const { doer, ride } of plan(day, key).day.things) {
      expect(doer).toBe("you");
      expect(["taxi", "bus", "lost", undefined]).toContain(ride);
    }
});

it("shows the clash when a dinner falls into a shift, and does not cut the shift in two", () => {
  const { day } = dayOf("restaurant 5 to 11, dinner with Moya 7:30", {
    people: [somebody("Moya")],
    things: [
      thing("restaurant 5 to 11", "Work at the restaurant", { start: "17:00", end: "23:00", place: "work" }),
      thing("dinner with Moya 7:30", "Dinner with Moya", { start: "19:30", place: "food", with: ["Moya"] }),
    ],
  });
  expect(day.things.map(({ title }) => title)).toEqual(["Work at the restaurant", "Dinner with Moya"]);
  expect(problems(day)).toHaveLength(1);
});

it("loses only the next thing to a bus that drove past", () => {
  const text = "lecture at 9, shift at the cafe 6 to 10 pm, my bus just drove past me";
  const { day } = dayOf(text, {
    things: [
      thing("lecture at 9", "Lecture", { start: "09:00", place: "school" }),
      thing("shift at the cafe 6 to 10 pm", "Work at the cafe", {
        ...{ start: "18:00", end: "22:00", place: "work" },
      }),
    ],
    news: [news("noRide", "my bus just drove past me", { things: ["lecture", "work-at-the-cafe"] })],
  });
  expect(stuckIn(day)).toEqual(["Lecture"]);
});

it("takes the reason for a call for a reason, and not for trouble with the call", () => {
  const said = "the oven is broken so I must phone the repair man before 5";
  const { day, unsure } = dayOf(said, {
    things: [thing(said, "Phone the repair man", { by: "17:00", place: "online" })],
    news: [news("off", said, { things: ["phone-the-repair-man"] })],
  });
  expect(stuckIn(day)).toEqual([]);
  expect(unsure).toEqual([]);
});

it("takes the call that Mum asks for as that call, and sends nobody to her", () => {
  const said = "mum wants me to call her about her knee";
  const { day } = dayOf(`gym at 6, ${said}`, {
    people: [somebody("mum")],
    things: [
      thing("gym at 6", "Gym", { start: "18:00", place: "gym" }),
      thing(said, "Call Mum about her knee", { place: "online", with: ["mum"] }),
    ],
    news: [news("needed", said, { with: ["mum"] })],
  });
  expect(day.things.map(({ title }) => title)).toEqual(["Gym"]);
});

it("knows from their words who is no longer alive, and who only has a funeral to go to", () => {
  expect(hasDied("Tomorrow is one year since Willem died. Lunch with Pieter", "Willem")).toBe(true);
  expect(hasDied("Tomorrow is one year since Willem died. Lunch with Pieter", "Pieter")).toBe(false);
});
