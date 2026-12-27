// Whole days the way people type them, with what a model wrote down of them. It is right word for word and still not how a day works:
// a sick childminder is not who needs looking after, and a cafe does not move to the evening.
import { expect, it } from "vitest";
import {
  amiss,
  answersTo,
  applyShock,
  asPlanned,
  changes,
  nameOf,
  nameThing,
  openingOf,
  plan,
  problems,
  pull,
  read,
  settle,
  TEMPERS,
} from "../src/index.ts";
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

const eightDays = (day: Day) => TEMPERS.map(({ key }) => plan(day, key).day);

it("knows that whoever gets off nights at six worked last night, and is back in tonight", () => {
  const day = dayOf("I get off nights at 6 am, plumber 9 to 11, lunch with Bev at 10, back in at 10 pm", {
    people: [{ name: "Bev", role: "adult", side: "home" }],
    things: [
      thing("I get off nights at 6 am", "Nights shift", { place: "work", end: "06:00" }),
      thing("plumber 9 to 11", "Plumber", { place: "home", start: "09:00", end: "11:00" }),
      thing("lunch with Bev at 10", "Lunch with Bev", { place: "food", start: "10:00", with: ["Bev"] }),
      thing("back in at 10 pm", "Back in for nights", { place: "work", start: "22:00" }),
    ],
  });
  expect(find(day, /last night/i)!.end).toBe(6 * 60);
  expect(problems(day)).toHaveLength(1);
  for (const { things } of eightDays(day))
    expect(things.find(({ title }) => /tonight/i.test(title))).toMatchObject({
      ...{ start: 22 * 60, state: "on", place: "work" },
    });
});

it("knows that a shift you finish at six is over then, and that you sleep after it", () => {
  const day = dayOf("06:00 I finish night shift at the laundry. 08:00-14:00 sleep. 22:00 night shift again", {
    people: [],
    things: [
      thing("06:00 I finish night shift at the laundry", "Finish night shift at the laundry", {
        ...{ place: "work", start: "06:00" },
      }),
      thing("08:00-14:00 sleep", "Sleep", { place: "home", start: "08:00", end: "14:00" }),
      thing("22:00 night shift again", "Night shift at the laundry", { place: "work", start: "22:00" }),
    ],
  });
  expect(day.things.map(({ end }) => end).sort((a, b) => a - b)[0]).toBe(6 * 60);
  expect(problems(day)).toEqual([]);
});

it("makes the cupcakes in time for the bake sale, in as long as they take", () => {
  const text =
    "Theo has dentist at 3:40, Inez gets out of band at 4. Connie could get one of them, she needs her prescription before 6. 24 cupcakes for the bake sale, drop off is 5 to 6 at the gym. havent made any";
  const day = dayOf(text, {
    people: [
      { name: "Connie", role: "adult", side: "home", helps: true },
      { name: "Theo", role: "child", side: "home" },
      { name: "Inez", role: "child", side: "home" },
    ],
    things: [
      thing("Theo has dentist at 3:40", "Theo's dentist", { start: "15:40", with: ["Theo"], fixed: true }),
      thing("Inez gets out of band at 4", "Pick up Inez from band", {
        ...{ place: "school", start: "16:00", with: ["Inez"], fixed: true },
      }),
      thing("she needs her prescription before 6", "Pick up Connie's prescription", {
        ...{ place: "shop", by: "18:00", with: ["Connie"] },
      }),
      thing("24 cupcakes for the bake sale", "Make 24 cupcakes", { place: "home", by: "17:00" }),
      thing("drop off is 5 to 6 at the gym", "Drop off 24 cupcakes at the bake sale", {
        ...{ place: "gym", where: "the gym", start: "17:00", end: "18:00" },
      }),
    ],
  });
  for (const after of eightDays(day)) {
    expect(problems(after)).toEqual([]);
    const made = find(after, /make 24/i)!,
      handed = find(after, /drop off/i)!;
    expect(made.end - made.start).toBeGreaterThanOrEqual(45);
    expect(handed).toMatchObject({ state: "on" });
    expect(handed.start).toBeGreaterThanOrEqual(Math.max(made.end, 17 * 60));
    expect(handed.end).toBeLessThanOrEqual(18 * 60);
  }
});

it("does not send you to somebody else's rehearsal, and asks who can be with the baby", () => {
  const day = dayOf(
    "Tuning at the concert hall 9 till 11.30, soloist rehearses at 12 so no delay possible. creche is closed, strike",
    {
      people: [
        { name: "Imke", role: "child", side: "home" },
        { name: "Soloist", role: "adult", side: "work" },
      ],
      things: [
        thing("Tuning at the concert hall 9 till 11.30", "Tuning at the concert hall", {
          ...{ where: "concert hall", start: "09:00", end: "11:30" },
        }),
        thing("soloist rehearses at 12 so no delay possible", "Soloist rehearsal", {
          ...{ where: "concert hall", start: "12:00", with: ["Soloist"], fixed: true },
        }),
      ],
      news: [news("minding", "creche is closed, strike", { with: ["Imke"] })],
    },
  );
  expect(find(day, /rehearsal/i)).toBeUndefined();
  expect(openingOf(day)!.asks).toMatch(/^Who could look after Imke/);
});

it("gives the dog his morning pill in the morning, and Mum's broken car stops nobody else", () => {
  const day = dayOf(
    "shift at the clinic 7 to 3 cant move it. my mom was gonna take nico to the dentist 3:45 but her car wont start. the dog needs his pill at 8am",
    {
      people: [
        { name: "Nico", role: "child", side: "home" },
        { name: "Mom", role: "adult", side: "home", helps: false },
        { name: "Brother", role: "adult", side: "home", helps: true },
      ],
      things: [
        thing("shift at the clinic 7 to 3 cant move it", "Shift at the clinic", {
          ...{ place: "work", where: "clinic", start: "07:00", end: "15:00", fixed: true },
        }),
        thing("nico to the dentist 3:45", "Nico's dentist appointment", { start: "15:45", with: ["Nico"] }),
        thing("the dog needs his pill at 8am", "Give the dog his pill", { place: "home", start: "08:00" }),
      ],
      news: [news("noRide", "her car wont start", { things: ["Nico's dentist appointment"] })],
    },
  );
  expect(problems(day)).toHaveLength(1);
  for (const after of eightDays(day)) {
    const pill = find(after, /pill/i)!;
    expect(pill.state).toBe("on");
    expect(Math.abs(pill.start - 8 * 60)).toBeLessThanOrEqual(120);
  }
});

it("keeps you in the car when it has to be you, and finds the clinic another day", () => {
  const day = dayOf(
    "beto has his drivers test at 11:15 and i have to be the one in the car w him. moms cardiologist moved her to 11:30 today. ana can help",
    {
      people: [
        { name: "Beto", role: "child", side: "home" },
        { name: "Mum", role: "adult", side: "home", helps: false },
        { name: "Ana", role: "adult", side: "home", helps: true },
      ],
      things: [
        thing(
          "beto has his drivers test at 11:15 and i have to be the one in the car w him",
          "Beto's driving test",
          { start: "11:15", with: ["Beto"], fixed: true },
        ),
        thing("moms cardiologist moved her to 11:30 today", "Take Mum to the cardiologist", {
          ...{ place: "clinic", start: "11:30", with: ["Mum"], fixed: true },
        }),
      ],
      news: [
        news("newTime", "moms cardiologist moved her to 11:30 today", {
          ...{ things: ["Take Mum to the cardiologist"], from: "11:30" },
        }),
      ],
    },
  );
  expect(problems(day)).toHaveLength(1);
  for (const after of eightDays(day)) {
    expect(find(after, /driving test/i)).toMatchObject({ doer: "you", state: "on" });
    expect(find(after, /cardiologist/i)!.state).not.toBe("off");
  }
});

it("never puts a wardrobe in a taxi", () => {
  const day = dayOf(
    "Van's failed its MOT so no van till 4. wardrobe to be delivered at 1pm. Pick Fen up 3.30",
    {
      people: [{ name: "Fen", role: "child", side: "home" }],
      things: [
        thing("wardrobe to be delivered at 1pm", "Deliver Mrs Okafor's wardrobe", { start: "13:00" }),
        thing("Pick Fen up 3.30", "Pick up Fen", { place: "school", start: "15:30", with: ["Fen"] }),
      ],
      news: [
        news("noRide", "Van's failed its MOT so no van till 4", {
          ...{ who: "you", until: "16:00", things: ["Deliver Mrs Okafor's wardrobe", "Pick up Fen"] },
        }),
      ],
    },
  );
  expect(problems(day).length).toBeGreaterThan(0);
  for (const after of eightDays(day)) {
    const wardrobe = find(after, /wardrobe/i)!;
    expect(wardrobe.ride).not.toBe("taxi");
    if (wardrobe.state === "on") expect(wardrobe.start).toBeGreaterThanOrEqual(16 * 60);
  }
});

it("asks what to do about the dialysis, and never offers a day without it", () => {
  const day = dayOf("Gord has dialysis at 11:15 and I have to take him. court at 11, both can't move", {
    people: [{ name: "Gord", role: "adult", side: "home", helps: false }],
    things: [
      thing("Gord has dialysis at 11:15 and I have to take him", "Take Gord to dialysis", {
        ...{ place: "clinic", start: "11:15", with: ["Gord"], fixed: true },
      }),
      thing("court at 11", "Court hearing", { start: "11:00", fixed: true }),
    ],
  });
  const { asks, must } = openingOf(day)!;
  expect(asks).not.toMatch(/without/i);
  expect(must).toBe(true);
});

it("goes on with lunch when the sous chef is ill, and lets the critic come by", () => {
  const day = dayOf(
    "lunch service 12-3, food critic coming at 1, sous chef Ana just called, food poisoning",
    {
      people: [{ name: "Ana", role: "desk", side: "work" }],
      things: [
        thing("lunch service 12-3", "Lunch service", {
          ...{ place: "work", where: "Restaurant", start: "12:00", end: "15:00", with: ["Ana"] },
        }),
        thing("food critic coming at 1", "Food critic", { place: "work", start: "13:00" }),
      ],
      news: [news("cannot", "sous chef Ana just called, food poisoning", { who: "Ana" })],
    },
  );
  expect(problems(day)).toEqual([]);
  expect(find(day, /lunch/i)).toMatchObject({ state: "on", with: [] });
});

it("borrows a laptop once for all there is to do on it, and never a passport", () => {
  const broken = (what: string) =>
    dayOf(`standup 9, demo to the board at 11, my ${what}`, {
      things: [
        thing("standup 9", "Standup", { start: "09:00", place: "work" }),
        thing("demo to the board at 11", "Demo to the board", {
          ...{ start: "11:00", place: "work" },
        }),
      ],
      news: [news("off", `my ${what}`, { things: ["Standup", "Demo to the board"] })],
    });
  const laptop = broken("laptop died");
  expect(problems(laptop)).toHaveLength(2);
  expect(changes(laptop, plan(laptop, "quiet").day).map(({ says }) => says)).toEqual([
    "You borrow a laptop.",
  ]);
  const passport = broken("passport is lost");
  for (const { key } of TEMPERS)
    expect(plan(passport, key).pulls.map((one) => one.name)).not.toContain("borrow");
});

it("does not look after a flatmate who is locked out like a child", () => {
  const day = dayOf("work 9 to 5, my flatmate locked himself out", {
    people: [{ name: "flatmate", role: "adult", side: "home" }],
    things: [thing("work 9 to 5", "Work", { place: "work", start: "09:00", end: "17:00" })],
    news: [news("needed", "my flatmate locked himself out", { who: "flatmate", place: "home" })],
  });
  expect(find(day, /look after|be with/i)).toBeUndefined();
  expect(problems(day)).toEqual([]);
});

it("leaves the milking of a bad back to somebody else, and only that", () => {
  const day = dayOf("milk the cows at 6.30, vet at 10, my back is gone so I can't lift anything", {
    things: [
      thing("milk the cows at 6.30", "Milk the cows", { place: "work", start: "06:30" }),
      thing("vet at 10", "Vet for the cow", { place: "work", start: "10:00" }),
    ],
    news: [news("cannot", "my back is gone so I can't lift anything", { who: "you" })],
  });
  const hit = problems(day).flatMap(({ things }) => things);
  expect(new Set(hit)).toEqual(new Set([find(day, /milk/i)!.key]));
});

it("visits Gran for an hour in the visiting hours, and picks the parcel up tomorrow", () => {
  const day = dayOf("visit gran 2-4 visiting hours only. parcel from the post office, shuts at 5", {
    people: [{ name: "Gran", role: "adult", side: "home", helps: false }],
    things: [
      thing("visit gran 2-4 visiting hours only", "Visit Gran", {
        ...{ place: "clinic", start: "14:00", end: "16:00", with: ["Gran"] },
      }),
      thing("parcel from the post office, shuts at 5", "Pick up a parcel", { place: "shop", by: "17:00" }),
    ],
  });
  const visit = find(day, /gran/i)!;
  expect(visit.end - visit.start).toBe(60);
  expect(visit.due?.by).toBe(16 * 60);
  const parcel = find(day, /parcel/i)!;
  expect(pull(day, "later", { thing: parcel.key }).day.things.find((t) => t.key === parcel.key)!.state).toBe(
    "later",
  );
});

it("ices the cake before it goes, whichever they name first", () => {
  const day = dayOf("deliver the cake by 2, needs icing first", {
    things: [
      thing("deliver the cake by 2", "Deliver the cake", { place: "shop", by: "14:00" }),
      thing("needs icing first", "Ice the cake", { place: "home", by: "14:00" }),
    ],
  });
  expect(find(day, /^ice/i)!.end).toBeLessThanOrEqual(find(day, /deliver/i)!.start);
});

it.each([
  ["3 to 8 pm", "sleep from 3 pm to 8 pm"],
  ["11 to 2 pm", "sleep from 11 am to 2 pm"],
  ["from 9:30 to 11 am", "sleep from 9:30 am to 11 am"],
])("takes %s for an answer", (hours, sentence) => {
  expect(answersTo("When is sleep?", hours)[0]).toBe(sentence);
});

it("has somebody let the pup out by noon, and nobody skips the shift for it", () => {
  const said = "my dog sitter bailed, the pup can't be alone more than 4 hours.";
  const day = dayOf(`Vet nurse. shift 8-6. ${said} date at 8`, {
    people: [{ name: "the pup", role: "adult", side: "home", helps: false }],
    things: [
      thing("Vet nurse. shift 8-6.", "Work shift", { place: "work", start: "08:00", end: "18:00" }),
      thing("date at 8", "Date", { start: "20:00" }),
    ],
    news: [news("minding", said, { with: ["the pup"] })],
  });
  expect(find(day, /pup/i)).toMatchObject({ start: 12 * 60, state: "on" });
  expect(openingOf(day)).toMatchObject({ asks: "Who could let the pup out at noon?", friend: true });
});

it("never leaves a cat to be fed tomorrow", () => {
  const day = dayOf("teaching lab 1-4. forgot i said id feed my flatmates cat at 3", {
    things: [
      thing("teaching lab 1-4", "Teaching lab", { place: "work", start: "13:00", end: "16:00" }),
      thing("forgot i said id feed my flatmates cat at 3", "Feed flatmate's cat", { start: "15:00" }),
    ],
  });
  for (const { key } of TEMPERS) expect(find(plan(day, key).day, /cat/i), key).toMatchObject({ state: "on" });
});

it("reads 3,000 words as one number", () => {
  const { day } = read("finish the 3,000 word contract due at 5pm, dentist at 3", { minute: 8 * 60 });
  expect(find(day, /contract/i)!.end).toBe(17 * 60);
  expect(problems(day)).toEqual([]);
});

it.each([
  ["Bake and ice the cake", "baking and icing the cake"],
  ["Wash and iron the shirts", "washing and ironing the shirts"],
  ["Sort out the boiler", "sorting out the boiler"],
  ["Be at the pier with the van", "being at the pier with the van"],
  ["Pick up Husband", "picking up your husband"],
  ["Daughter's recital", "your daughter's recital"],
  ["Cleaner", "the cleaner"],
])("speaks of %s as %s", (title, name) => {
  expect(nameThing({ title })).toBe(name);
});

it("never puts off Mum's heart, and asks who could go with her", () => {
  const moved = "moms cardiologist moved her to 11:30 today!! across town and she wont go alone";
  const day = dayOf(
    `beto has his drivers test at 11:15 and i have to be the one in the car w him. ${moved}`,
    {
      people: [
        { name: "Beto", role: "child", side: "home" },
        { name: "Mom", role: "adult", side: "home", helps: false },
      ],
      things: [
        thing(
          "beto has his drivers test at 11:15 and i have to be the one in the car w him",
          "Beto's driving test",
          { start: "11:15", with: ["Beto"], fixed: true },
        ),
        thing(moved, "Mom's cardiologist", { place: "clinic", start: "11:30", with: ["Mom"] }),
      ],
    },
  );
  for (const { key } of TEMPERS)
    expect(find(plan(day, key).day, /cardio/i), key).toMatchObject({ state: "on", start: 11 * 60 + 30 });
  expect(openingOf(day)).toMatchObject({ friend: true, asks: "Who could go with Mom at 11:30 am?" });
});

it("has a birthday dinner tonight, whatever a planner likes", () => {
  const day = dayOf("shift 7 to 3, dentist at 2, dads 70th dinner at 6:30", {
    things: [
      thing("shift 7 to 3", "Shift", { place: "work", start: "07:00", end: "15:00" }),
      thing("dentist at 2", "Dentist", { place: "clinic", start: "14:00" }),
      thing("dads 70th dinner at 6:30", "Dad's 70th dinner", { start: "18:30" }),
    ],
  });
  expect(problems(day)).toHaveLength(1);
  for (const { key } of TEMPERS)
    expect(find(plan(day, key).day, /70th/i), key).toMatchObject({ state: "on" });
});

it("asks no customer for a favour, and nobody who is only the name of a table", () => {
  const day = dayOf("Mrs Okafor's wardrobe at 1pm. the Harris table has to come out of clamps by 10", {
    people: ["Mrs Okafor", "Harris"].map((name) => ({ name, role: "adult", side: "home", helps: true })),
    things: [
      thing("Mrs Okafor's wardrobe at 1pm", "Fit Mrs Okafor's wardrobe", {
        ...{ start: "13:00", with: ["Mrs Okafor"] },
      }),
      thing("the Harris table has to come out of clamps by 10", "Take the Harris table out of clamps", {
        by: "10:00",
      }),
    ],
  });
  expect(day.people.filter(({ role, helps }) => role === "adult" && helps !== false)).toEqual([]);
});
