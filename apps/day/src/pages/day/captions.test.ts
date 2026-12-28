import { SAMPLES, TEMPERS, type Day, type TemperKey, type Thing } from "day-rules";
import { expect, test } from "vitest";
import type { Plan } from "../../live/types";
import { askedIn, askFirst, isSaid, meanwhile, planName, told } from "./captions";

const taxi = (goal: string) => ({ kind: "ride" as const, says: `You take a taxi to ${goal}.` });

test("whoever takes four taxis reads that once, and nothing else is lost", () => {
  const lunch = { kind: "moved" as const, says: "Lunch moves from 1 pm to 2 pm." };
  expect(told([taxi("the gym"), lunch])).toEqual(["You take a taxi to the gym.", lunch.says]);
  expect(told([taxi("the gym"), lunch, taxi("the salon")])).toEqual([
    "You take a taxi to the gym and to the salon.",
    lunch.says,
  ]);
  const back = { kind: "ride" as const, says: "You take a taxi from work to the salon." };
  expect(told([taxi("the gym"), back, taxi("lunch"), taxi("dinner")])).toEqual([
    "You take a taxi to all four places.",
  ]);
});

test("does not say below the headline what the headline has just said, unless there is an hour in it that is new", () => {
  const headline = "Your neighbour lets the plumber in at 2 pm while you do the interview";
  expect(isSaid("Your neighbour lets the plumber in at 2 pm.", headline)).toBe(true);
  expect(isSaid("Your neighbour lets the plumber in at 3 pm.", headline)).toBe(false);
  expect(isSaid("Pick up Sam from school by taxi.", headline)).toBe(false);
});

const stop = (key: string, title: string, hour: number, more: Partial<Thing> = {}): Thing => ({
  ...{
    key,
    title,
    start: hour * 60,
    end: hour * 60 + 60,
    doer: "you",
    with: [],
    place: "other",
    where: title,
  },
  ...{ weight: 2, firm: [], light: false, state: "on", stuck: null },
  ...more,
});
/** The dentist, lunch with Nina, a call and dinner, on a day in their own words. */
const own: Day = {
  ...{ minute: 7 * 60, travel: 20, wrong: "The call runs late.", blocks: [] },
  friend: { problem: "The call runs late.", plans: [] },
  people: [
    SAMPLES[0]!.day.people.find(({ role }) => role === "you")!,
    { key: "nina", name: "Nina", role: "adult", side: "home", ink: 0 },
  ],
  things: [
    stop("dentist", "Dentist", 10, { firm: ["time"] }),
    stop("lunch", "Lunch with Nina", 13, { with: ["nina"] }),
    stop("call", "Client call", 15, { place: "online", where: "Online", weight: 3 }),
    stop("dinner", "Dinner", 19),
  ],
};
const after = (key: string, more: Partial<Thing>): Day => ({
  ...own,
  things: own.things.map((one) => (one.key === key ? { ...one, ...more } : one)),
});
const called = (key: TemperKey, day: Day, from = own) =>
  planName(from, day, { key, name: TEMPERS.find((one) => one.key === key)!.name, letters: [] });

test("on a day of your own no plan is named after what it does not do", () => {
  const waits = after("lunch", { state: "later" });
  expect(called("keep", waits)).toBe("Let one thing wait");
  expect(called("keep", after("lunch", { state: "off" }))).toBe("Let one thing go");
  expect(called("people", waits)).toBe("Somebody has to wait");
  expect(called("evening", waits)).toBe("Done by 8 pm");
  expect(called("ask", waits)).toBe("No help needed");
  expect(called("home", waits)).toBe("You still go out");
});

test("a plan that does what its name says keeps the name", () => {
  const early = after("dentist", { start: 9 * 60, end: 10 * 60 });
  expect(called("keep", early)).toBe("Keep every promise");
  expect(called("people", early)).toBe("People first");
  expect(called("big", early)).toBe("Protect the big one");
  expect(called("evening", after("dinner", { state: "later" }))).toBe("Free evening");
});

test("the dentist has to agree to another hour, although no message can reach them", () => {
  const { friend: _, ...sample } = own;
  const asked = (day: Day, to: string[], from: Day = own) =>
    askedIn(from, day, { letters: to.map((to) => ({ to, asks: true })) } as unknown as Plan);
  const moved = after("dentist", { start: 9 * 60, end: 10 * 60 });
  expect(asked(moved, ["nina"])).toBe("Asks Nina and the dentist");
  expect(asked(moved, ["nina"], sample)).toBe("Asks Nina");
  expect(asked(after("dentist", { state: "off" }), ["nina"])).toBe("Asks Nina");
  // The plan forgot to write to Nina. They have to agree all the same.
  expect(asked(after("lunch", { start: 12 * 60, end: 13 * 60 }), [])).toBe("Asks Nina");
});

test("the salon is asked for another hour, and only told about a no", () => {
  const says = "Tell the salon that the haircut moves from 11 am to 10:05 am.";
  expect(askFirst(own, says)).toBe("Ask the salon if the haircut can move from 11 am to 10:05 am.");
  expect(askFirst(own, "Tell the dentist that it moves from 10:30 am to 10 am.")).toBe(
    "Ask the dentist if your appointment can move from 10:30 am to 10 am.",
  );
  expect(askFirst(own, "Tell the salon: “Could you move my haircut to 10:20?”")).toBe(
    "Ask the salon: “Could you move my haircut to 10:20?”",
  );
  expect(askFirst(own, "Tell the salon: “I can't come today.”")).toBeNull();
  expect(askFirst(own, "Tell the dentist that you can't make it today.")).toBeNull();
  expect(askFirst(SAMPLES[0]!.day, says)).toBeNull();
});

test("a plan says it when your child is with you during what the day is about", () => {
  const { day } = SAMPLES[0]!,
    pitch = day.things.find(({ weight }) => weight === 3)!,
    child = day.people.find(({ role }) => role === "child")!;
  const care = (start: number): Day => ({
    ...day,
    things: [
      ...day.things,
      {
        ...pitch,
        key: "care",
        title: "Look after",
        light: true,
        weight: 2,
        with: [child.key],
        doer: "you",
        start,
        end: start + 60,
      },
    ],
  });
  expect(meanwhile(day, care(pitch.start - 30))).toContain(`${child.name} is with you during`);
  expect(meanwhile(day, care(pitch.end + 30))).toBeNull();
  expect(meanwhile(day, day)).toBeNull();
});
