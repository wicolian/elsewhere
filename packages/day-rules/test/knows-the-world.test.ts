import { expect, it } from "vitest";
import { applyShock, plan, problems, pull, read, TEMPERS } from "../src/index.ts";
import type { Day, Thing } from "../src/index.ts";

const typed = (text: string, minute = 480): Day => {
  const { day, shock } = read(text, { minute });
  return applyShock(day, shock!);
};
const thing = (day: Day, word: string) => day.things.find((t) => t.title.toLowerCase().includes(word))!;
const refusal = (day: Day, name: string, args: unknown) => {
  try {
    return pull(day, name, args).says;
  } catch (error) {
    return (error as Error).message;
  }
};
const PEOPLE: Day["people"] = [
  { key: "you", name: "You", role: "you", side: "home", ink: 0 },
  { key: "jo", name: "Jo", role: "adult", side: "home", ink: 1 },
  { key: "priya", name: "Priya", role: "adult", side: "work", ink: 2 },
  { key: "maya", name: "Maya", role: "adult", side: "work", ink: 3 },
];
const dayOf = (...things: (Partial<Thing> & { title: string })[]): Day => ({
  minute: 420,
  travel: 20,
  wrong: null,
  people: PEOPLE,
  blocks: [],
  things: things.map((given) => ({
    key: given.title,
    place: "work",
    where: "Work",
    start: 600,
    end: 660,
    doer: "you",
    with: [],
    weight: 1,
    firm: [],
    light: false,
    state: "on",
    stuck: null,
    ...given,
  })),
});

it("a place that is closed today does not open when you come later", () => {
  const closed = dayOf({ title: "Swim", place: "pool", where: "Pool", stuck: "The pool is closed today." });
  expect(refusal(closed, "move", { thing: "Swim", start: 900 })).toBe(
    "The pool is closed today, so another time today does not help. Leave it for another day, or do it somewhere else.",
  );
  for (const { key } of TEMPERS) expect(plan(closed, key).day.things[0]!.state, key).not.toBe("on");
});

it("but a no to one time is not a no to every time", () => {
  const no = dayOf({ title: "Haircut", place: "salon", where: "Hair salon", stuck: "The salon said no." });
  expect(problems(pull(no, "move", { thing: "Haircut", start: 900 }).day)).toEqual([]);
});

it("a shift at the hospital is a job, not a visit to the doctor", () => {
  const ill: Day = {
    ...dayOf(
      { title: "Shift at the hospital", firm: ["time", "place", "today"] },
      { title: "Close the cafe", start: 1080, end: 1140, firm: ["time", "place", "today"] },
    ),
    blocks: [{ key: "ill", who: "you", from: 420, until: 1440, where: "Home", why: "You are ill." }],
  };
  for (const { key } of TEMPERS) {
    const after = plan(ill, key).day;
    expect(problems(after, ill), key).toEqual([]);
    for (const { doer } of after.things) expect(["priya", "maya"], key).toContain(doer);
  }
  expect(refusal(ill, "hand", { thing: "Close the cafe", to: "jo" })).toMatch(
    /^Closing the cafe is part of a job, so Jo can't do it for you/,
  );
});

it("nobody is quietly dropped from their own meeting", () => {
  const clash = dayOf(
    { title: "Budget meeting", with: ["priya"], firm: ["time"] },
    { title: "Stand-up", place: "online", where: "Online", start: 630, end: 645, with: ["priya"] },
  );
  for (const { key } of TEMPERS) {
    const meeting = plan(clash, key).day.things.find((t) => t.key === "Budget meeting")!;
    if (meeting.state === "on") expect([meeting.doer, ...meeting.with], key).toContain("priya");
  }
});

it("the dentist moves to the hour of a lunch, and it is the dentist that moves", () => {
  const { day, shock } = read("9 standup, 11 dentist, lunch with Sam at 1. The dentist moved to 1.", {
    minute: 480,
  });
  expect(shock!.move).toMatchObject([{ thing: thing(day, "dentist").key, start: 13 * 60 }]);
});

it("stuck until 8, said in the morning, is 8 in the evening", () => {
  for (const says of ["Jo is stuck at work until 8", "Jo is busy until 8"]) {
    const { shock } = read(`Jo picks up Leo at 3, dinner with Jo at 7. ${says}.`, { minute: 480 });
    expect(shock!.blocks, says).toMatchObject([{ who: "jo", until: 20 * 60 }]);
  }
});

it("a guest who is not coming needs nobody at the station", () => {
  const day = typed("Pick up Sam from the station at 5, groceries at 3. Sam can't make it.");
  expect(thing(day, "pick up")).toMatchObject({
    state: "off",
    stuck: "Sam is not coming, so there is nobody to pick up.",
  });
  expect(problems(day).some((p) => p.things.includes(thing(day, "pick up").key))).toBe(false);
});

it("when one thing can't be saved, the rest of the day still is", () => {
  // You are ill, and nobody else can fetch Leo. The meeting and the shopping are no reason to give up as well.
  const day = typed(
    "9 meeting with Maya at the office, groceries at 11, pick up Leo from school at 3. I am sick.",
  );
  expect(problems(day).length).toBeGreaterThan(2);
  for (const { key } of TEMPERS)
    expect(
      problems(plan(day, key).day, day).flatMap((p) => p.things),
      key,
    ).toEqual([thing(day, "pick up").key]);
});

it("when the flight moves to the morning, you pack before it and not in Rome", () => {
  const day = typed("groceries at 9, pack at 1, flight to Rome at 3pm. The flight moved to 11am.", 420);
  expect(problems(day).map((p) => p.says)).toContain(
    "The flight to Rome is before that, so packing can't happen as planned.",
  );
  expect(refusal(day, "move", { thing: thing(day, "pack").key, start: 18 * 60 })).toMatch(
    /^Packing comes before the flight to Rome/,
  );
  for (const { key } of TEMPERS) {
    const after = plan(day, key).day;
    expect(problems(after, day), key).toEqual([]);
    expect(thing(after, "pack").end, key).toBeLessThanOrEqual(11 * 60);
  }
});

it("a shift that takes longer still began when it did, and nobody walks out in the middle of it", () => {
  const day = typed(
    "Shift at the cafe 9 to 3, pick up Ella at 3:30, dentist at 5, dinner with Ben at 7:30. My shift runs over by 2 hours.",
    660,
  );
  expect(thing(day, "shift")).toMatchObject({ start: 9 * 60, end: 17 * 60 });
  for (const { key } of TEMPERS)
    expect(thing(plan(day, key).day, "shift"), key).toMatchObject({
      state: "on",
      doer: "you",
      start: 9 * 60,
      end: 17 * 60,
    });
});

it("when nothing broke, nothing has to change", () => {
  const day = typed(
    "8:30 drop Mia at nursery, 10 meeting with Raj, 1 lunch with Ana, pick up Mia at 4, 7 yoga. My car won't start.",
    450,
  );
  expect(problems(day)).toEqual([]);
  for (const key of ["ask", "keep", "big", "quiet"] as const) expect(plan(day, key).pulls, key).toEqual([]);
});

it("hears when somebody says they come later", () => {
  const { day, shock } = read(
    "Plumber between 9 and 12, call with Kim at 1. The plumber says he comes at 2.",
    { minute: 480 },
  );
  expect(day.things.map((t) => t.title)).toEqual(["Plumber", "Call with Kim"]);
  expect(shock!.move).toMatchObject([{ thing: thing(day, "plumber").key, start: 14 * 60 }]);
});
