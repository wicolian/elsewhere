import { describe, expect, it } from "vitest";
import { applyShock, plan, problems, pull, SAMPLES, TEMPERS } from "../src/index.ts";
import type { Day, Shock, Thing } from "../src/index.ts";

const WALK: Shock = {
  says: "The buses are on strike. You have to walk everywhere.",
  travel: 60,
  add: [],
  move: [],
  stuck: [],
  blocks: [],
};
const thing = (
  key: string,
  title: string,
  where: string,
  start: number,
  more: Partial<Thing> = {},
): Thing => ({
  key,
  title,
  place: "other",
  where,
  start,
  end: start + 45,
  doer: "you",
  with: [],
  weight: 2,
  firm: [],
  light: false,
  state: "on",
  stuck: null,
  ...more,
});
const dayAt = (minute: number, ...things: Thing[]): Day => ({
  minute,
  travel: 20,
  wrong: null,
  things,
  blocks: [],
  people: [
    { key: "you", name: "You", role: "you", side: "home", ink: 0 },
    { key: "jo", name: "Jo", role: "adult", side: "home", ink: 1 },
  ],
});
const says = (day: Day, before?: Day) => problems(day, before).map((p) => p.says);

it("the bride needs an hour to the garden as well, whoever takes the photos", () => {
  const { day, shocks } = SAMPLES.find((s) => s.key === "photographer")!,
    storm = applyShock(
      day,
      shocks.find((s) => s.key === "storm")!,
    );
  const { day: after } = pull(storm, "hand", { thing: "portraits", to: "noor" });
  expect(says(after, storm)).toContain(
    "The bride has only 30 minutes to get from the ceremony to the family portraits, and it takes 60.",
  );
  for (const { key } of TEMPERS) expect(says(plan(storm, key).day, storm), key).toEqual([]);
});

describe("nobody is anywhere sooner than the way there takes", () => {
  const { day, shocks } = SAMPLES.find((s) => s.key === "student")!;

  it("an hour on foot from home, and revision starts in 40 minutes", () => {
    const strike = applyShock(
      day,
      shocks.find((s) => s.key === "strike")!,
    );
    expect(says(strike)[0]).toBe(
      "You have only 40 minutes to get from home to revision with Omar, and it takes 60.",
    );
    for (const { key } of TEMPERS) {
      const after = plan(strike, key).day;
      expect(says(after, strike), key).toEqual([]);
      for (const t of after.things)
        if (t.state === "on" && t.doer === "you" && !["Home", "Online"].includes(t.where))
          expect(t.start, `${key}: ${t.title}`).toBeGreaterThanOrEqual(day.minute + 60);
    }
  });

  it("starts from where you are, when the day knows it", () => {
    const things = [thing("gym", "Gym", "Gym", 480), thing("dentist", "Dentist", "Dentist", 570)];
    // In the gym until 8:45, and it is 8:30. Or it is 8:50, and you can't have come far.
    expect(says(applyShock(dayAt(510, ...things), WALK))).toEqual([
      "You have only 45 minutes to get from the gym to the dentist, and it takes 60.",
    ]);
    expect(says(applyShock(dayAt(530, ...things), WALK))).toEqual([
      "You have only 40 minutes to get from Gym to the dentist, and it takes 60.",
    ]);
    // Two hours later you can be anywhere.
    expect(says(applyShock(dayAt(650, ...things, thing("bank", "Bank", "Bank", 660)), WALK))).toEqual([]);
  });

  it("a day that says nothing about the ways gets the benefit of the doubt", () => {
    const early = dayAt(535, thing("dentist", "Dentist", "Dentist", 540), thing("bank", "Bank", "Bank", 720));
    expect(says(early)).toEqual([]);
    expect(
      says(
        applyShock(early, {
          ...WALK,
          travel: null,
          says: "The bank is closed.",
          stuck: [{ thing: "bank", why: "The bank is closed." }],
        }),
      ),
    ).toEqual(["The bank is closed, so the bank can't happen as planned."]);
  });

  it("but a thing can't be moved to where you can't be yet, or be handed to you there", () => {
    const early = dayAt(
      535,
      thing("dentist", "Dentist", "Dentist", 600),
      thing("parcel", "Collect the parcel", "Post office", 545, { doer: "jo", end: 560 }),
    );
    expect(says(pull(early, "move", { thing: "dentist", start: 540 }).day, early)).toEqual([
      "You have only 5 minutes to get from home to the dentist, and it takes 20.",
    ]);
    expect(says(pull(early, "move", { thing: "dentist", start: 555 }).day, early)).toEqual([]);
    expect(says(pull(early, "hand", { thing: "parcel", to: "you" }).day, early)).toEqual([
      "You have only 10 minutes to get from home to collecting the parcel, and it takes 20.",
    ]);
    // Whoever is at the door already can wait there.
    const atTheDoor = dayAt(535, thing("dentist", "Dentist", "Dentist", 540));
    expect(says(pull(atTheDoor, "move", { thing: "dentist", start: 545 }).day, atTheDoor)).toEqual([]);
  });
});
