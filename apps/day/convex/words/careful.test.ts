// @vitest-environment node
// Every word somebody types is read by a model, and code holds what it wrote against the words. Mastra and the app are the
// real ones. Only the model at the other end of the line is not.
import { plan, problems, TEMPERS } from "day-rules";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
// Loaded before the model is switched on, as on a server that has been up for a while.
import "./careful";
import { ANY_TIME, TOOK_TOO_LONG } from "./late";
import type { Body } from "../../scripts/fake-model";
import { answer } from "../../scripts/fake-model";
import { app, HOUR, ME, MODEL_URL, refusal, STRANGER, switchOnModel } from "../test.setup";
import type { App } from "../test.setup";
import { understand } from "../../src/live/understand";

const COURT = "court hearing at 10, statistics exam at 2, dinner with Ana at 7";
const COURT_READ = {
  people: [{ name: "Ana", role: "adult", side: "home" }],
  things: [
    { key: "court", said: "court hearing at 10", title: "Court hearing", place: "other", start: "10:00" },
    { key: "exam", said: "statistics exam at 2", title: "Statistics exam", place: "school", start: "14:00" },
    {
      ...{ key: "dinner", said: "dinner with Ana at 7", title: "Dinner with Ana", place: "food" },
      ...{ start: "19:00", with: ["Ana"] },
    },
  ],
};
const ONLY_LATE = "Ana can only make it at 9:30";
const MOVED = "The court moved my hearing to 2 pm";
const moved = (from: string) => ({
  news: [{ what: "newTime", said: MOVED, why: MOVED, things: ["court-hearing"], from }],
});
let a: App, heard: Body[], said: string[], answers: (object | null)[], switchOff: () => void;

beforeEach(() => {
  a = app();
  [heard, said, answers] = [[], [], []];
  vi.stubEnv("READER_MODEL", "pretend");
  switchOff = switchOnModel();
  vi.stubGlobal("fetch", async (to: unknown, init: RequestInit) => {
    if (!String(to).startsWith(MODEL_URL)) throw new Error("Nobody lives there");
    heard.push(JSON.parse(String(init.body)) as Body);
    const next = answers.shift();
    return next ? written(next) : new Response("busy", { status: 400 });
  });
  for (const how of ["log", "info", "warn", "error", "debug"] as const)
    vi.spyOn(console, how).mockImplementation((...all) => void said.push(all.join(" ")));
});
afterEach(() => {
  switchOff();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const written = (given: object) =>
  Response.json({
    ...answer({ messages: [] }),
    choices: [
      {
        index: 0,
        finish_reason: "tool_calls",
        message: {
          role: "assistant",
          content: null,
          tool_calls: [
            {
              id: "call_0",
              type: "function",
              function: {
                name: "write",
                arguments: JSON.stringify({ people: [], things: [], news: [], questions: [], ...given }),
              },
            },
          ],
        },
      },
    ],
  });
const blank = () => a.t.mutation(api.days.start, { visitor: ME, midnight: Date.now() - 8 * HOUR });
const whenRead = (day: Id<"days">) =>
  vi.waitFor(
    async () => {
      const seen = await a.view(day);
      expect(seen.reading).toBe(false);
      return seen;
    },
    { timeout: 10_000, interval: 50 },
  );
const tell = async (day: Id<"days">, how: "day" | "trouble", text: string, ...given: (object | null)[]) => {
  answers = given;
  await a.t.mutation(how === "day" ? api.words.read.intoDay : api.shocks.tell, { day, visitor: ME, text });
  return await whenRead(day);
};
const startOf = ({ day }: Awaited<ReturnType<App["view"]>>, title: string) =>
  day.things.find((one) => one.title === title)?.start;

test("what the words do not say goes back to the model once, with what is wrong with it", async () => {
  const day = await blank();
  await tell(day, "day", COURT, COURT_READ);
  expect(heard).toHaveLength(1);
  const seen = await tell(day, "trouble", MOVED, moved("16:00"), moved("14:00"));
  expect(heard).toHaveLength(3);
  expect(JSON.stringify(heard[2]!.messages)).toMatch(/Not right yet.*4 pm/s);
  expect(startOf(seen, "Court hearing")).toBe(14 * 60);
  expect(said.join()).not.toMatch(/hearing/i);
});

test("where the rules glue two things into one, the day is what the model read of all of it", async () => {
  const stop = (said: string, title: string, start: string) => ({
    ...{ key: title.toLowerCase(), said, title, start, place: title === "Lunch" ? "food" : "work" },
  });
  const { day, unsure } = await tell(
    await blank(),
    "day",
    "standup 10 design crit 11.30 lunch 1 interviews 3",
    {
      things: [
        stop("standup 10", "Standup", "10:00"),
        stop("design crit 11.30", "Design crit", "11:30"),
        stop("lunch 1", "Lunch", "13:00"),
        stop("interviews 3", "Interviews", "15:00"),
      ],
    },
  );
  expect(day.things.map(({ title, start }) => [title, start / 60])).toEqual([
    ["Standup", 10],
    ["Design crit", 11.5],
    ["Lunch", 13],
    ["Interviews", 15],
  ]);
  expect(unsure).toEqual([]);
});

test("a hopeless day says so and gets no plans until you choose, and only you choose", async () => {
  const day = await blank();
  await tell(day, "day", COURT, COURT_READ);
  const { choice, questions } = await tell(day, "trouble", MOVED, moved("14:00"));
  expect(choice?.things).toHaveLength(2);
  expect(questions).toMatchObject([{ kind: "canItMove", answers: ["No", "Yes"] }]);
  expect(await refusal(a.t.mutation(api.ask.start, { day, visitor: ME }))).toBe(choice!.says);

  const miss = { day, thing: choice!.things[1]! };
  expect(await refusal(a.t.mutation(api.days.giveUp, { ...miss, visitor: STRANGER }))).not.toBe(
    "nothing was refused",
  );
  await a.t.mutation(api.days.giveUp, { ...miss, visitor: ME });
  const after = await a.view(day);
  expect(after.choice).toBeNull();
  expect(after.day.things.find(({ key }) => key === miss.thing)?.state).toBe("off");
});

test("what they can't miss in the news is there in all eight plans, whoever read it", async () => {
  const text = "My dentist moved my appointment to 1 pm and I cannot miss it",
    said = "My dentist moved my appointment to 1 pm";
  const news = { what: "newTime", said, why: said, things: ["dentist"], from: "13:00" };
  for (const read of [{ news: [news] }, null]) {
    const day = await blank();
    const plain = (title: string, start: string) => ({
      ...{ key: title.toLowerCase(), said: `${title.toLowerCase()} at ${+start.slice(0, 2) % 12}` },
      ...{ title, place: title === "Dentist" ? "clinic" : "food", start },
    });
    await tell(day, "day", "dentist at 11, lunch at 1, gym at 4", {
      things: [plain("Dentist", "11:00"), plain("Lunch", "13:00"), plain("Gym", "16:00")],
    });
    const seen = await tell(day, "trouble", text, read);
    expect(startOf(seen, "Dentist")).toBe(13 * 60);
    expect(seen.unsure.join()).not.toMatch(/miss it/);
    for (const { key } of TEMPERS)
      expect(plan(seen.day, key).day.things.find(({ title }) => title === "Dentist")).toMatchObject({
        ...{ state: "on", start: 13 * 60, doer: "you" },
      });
  }
});

test("a question stays until it is answered, and what the answer does needs no model", async () => {
  const day = await blank();
  await tell(day, "day", COURT, COURT_READ);
  const { questions } = await tell(day, "trouble", MOVED, moved("14:00"));
  const [asked] = questions;
  const reply = { day, question: asked!.key, answer: 1 };
  expect(await refusal(a.t.mutation(api.words.read.answer, { ...reply, visitor: STRANGER }))).not.toBe(
    "nothing was refused",
  );
  expect((await a.view(day)).questions).toHaveLength(1);
  const calls = heard.length;
  await a.t.mutation(api.words.read.answer, { ...reply, visitor: ME });
  const after = await a.view(day);
  expect(after.questions).toEqual([]);
  expect(after.choice).toBeNull();
  expect(heard).toHaveLength(calls);
  expect(await refusal(a.t.mutation(api.words.read.answer, { ...reply, visitor: ME }))).toMatch(/already/);
});

test("without an answer from the model the rules read it, and the day says that it may be wrong", async () => {
  const { day, unsure } = await tell(await blank(), "day", COURT, null);
  expect(day.things.map(({ title }) => title)).toEqual([
    "Court hearing",
    "Statistics exam",
    "Dinner with Ana",
  ]);
  expect(unsure.join()).toMatch(/Check that the day is right/);
});

test("a wish that could be about anybody is asked about, and the answer is a wish and not news", async () => {
  const day = await a.t.mutation(api.days.start, { visitor: ME, sample: "parent" });
  const said = "not her again",
    spare = (who: string) => ({ says: who, wishes: [{ what: "spare", said, who }] });
  const seen = await tell(
    day,
    "trouble",
    said,
    { wishes: [{ what: "spare", said, who: "Maya" }] },
    {
      questions: [
        { about: said, asks: "Who do you want to leave alone?", answers: ["Maya", "Jo"].map(spare) },
      ],
    },
  );
  expect(seen.day.wishes).toBeUndefined();
  await a.t.mutation(api.words.read.answer, {
    day,
    visitor: ME,
    question: seen.questions[0]!.key,
    answer: 1,
  });
  const after = await a.view(day);
  expect(after.day.wishes?.map(({ says }) => says)).toEqual(["Not Jo"]);
  expect(after.day.wrong).toBeNull();
  expect(after.questions).toEqual([]);
});

test("a sentence the model left out is on the day when the rules understand it, and is told when they do not", async () => {
  const text = "Statistics exam at 2. Grandma looks after Tim from 9 to 5. Blorp the zindle twice.";
  const read = { things: [COURT_READ.things[1]!].map((one) => ({ ...one, said: "Statistics exam at 2" })) };
  const { day, unsure } = await tell(await blank(), "day", text, read, read);
  const look = day.things.find(({ start }) => start === 9 * 60)!;
  const names = (keys: (string | null)[]) => keys.map((key) => day.people.find((p) => p.key === key)?.name);
  expect(names([look.doer, ...look.with])).toEqual(["Grandma", "Tim"]);
  expect(day.things.filter(({ title }) => title === "Statistics exam")).toHaveLength(1);
  expect(unsure.join()).not.toMatch(/Grandma/);
  expect(unsure.join()).toMatch(/zindle/);
});

test("somebody the model wrote down without a thing to do gets the thing that the rules read", async () => {
  const text = "Work in the office 9 to 5. Grandma looks after Tim from 9 to 5.";
  const read = {
    people: ["Grandma", "Tim"].map((name) => ({
      name,
      role: name === "Tim" ? "child" : "adult",
      side: "home",
    })),
    things: [
      {
        key: "work",
        said: "Work in the office 9 to 5",
        title: "Work",
        place: "work",
        start: "09:00",
        end: "17:00",
      },
    ],
    news: [
      { what: "cannot", said: "Grandma looks after Tim from 9 to 5", why: "", who: "Grandma", from: "17:00" },
    ],
  };
  const { day, unsure } = await tell(await blank(), "day", text, read, read);
  expect(day.things.map(({ start, doer }) => [start, doer])).toEqual([
    [9 * 60, "you"],
    [9 * 60, "grandma"],
  ]);
  expect(day.people.map(({ name }) => name).sort()).toEqual(["Grandma", "Tim", "You"]);
  expect(unsure).toEqual([]);
});

test("the hour somebody has is not lost when the model only writes down the car", async () => {
  const day = await blank();
  await tell(day, "day", COURT, COURT_READ);
  const noRide = {
    what: "noRide",
    said: "The car broke down",
    why: "Your car broke down.",
    things: ["dinner"],
  };
  const seen = await tell(
    day,
    "trouble",
    "The car broke down and Ana can only make it at 8",
    { news: [noRide] },
    { news: [noRide] },
  );
  expect(startOf(seen, "Dinner with Ana")).toBe(20 * 60);
  expect(seen.day.troubles).toEqual([
    { says: "The car broke down", acts: true },
    { says: "Ana can only make it at 8", acts: true },
  ]);
});

test("what has to stay is kept when the model only writes down what went wrong, and that is said once", async () => {
  const day = await blank();
  await tell(day, "day", COURT, COURT_READ);
  const said = "Ana can only do 8 pm",
    late = { what: "cannot", said, why: `${said}.`, who: "Ana", until: "20:00" };
  const read = { news: [late] };
  const seen = await tell(day, "trouble", `${said}. I can't miss the statistics exam`, read, read);
  expect(startOf(seen, "Dinner with Ana")).toBe(20 * 60);
  expect(seen.day.wrong).toBe(`${said}.`);
  expect(seen.day.wishes).toMatchObject([{ kind: "keep", thing: "statistics-exam" }]);
});

test.each([
  ["free until then", { people: [{ ...COURT_READ.people[0], until: "21:30" }] }],
  [
    "busy from then on",
    {
      news: [{ what: "cannot", said: ONLY_LATE, why: "Ana can't after 9:30 pm.", who: "Ana", from: "21:30" }],
    },
  ],
])("the one hour somebody has is when it happens, also when the model has them %s", async (_, more) => {
  const read = { ...COURT_READ, ...more },
    seen = await tell(await blank(), "day", `${COURT}. The car broke down and ${ONLY_LATE}`, read, read);
  expect(startOf(seen, "Dinner with Ana")).toBe(21 * 60 + 30);
  expect(seen.day.blocks.filter(({ who }) => who === "ana")).toEqual([]);
});

test("a date stays a date when the model takes them for a colleague, and what nobody can solve stays unsolved", async () => {
  const day = await blank();
  const text = "client call 11 to 12, pitch at 2:30, date with Ravi at 7:30";
  const { day: made } = await tell(day, "day", text, {
    people: [{ name: "Ravi", role: "adult", side: "work" }],
    things: [
      { key: "call", said: "client call 11 to 12", title: "Client call", place: "online", start: "11:00" },
      { key: "pitch", said: "pitch at 2:30", title: "Pitch", place: "other", start: "14:30" },
      {
        ...{ key: "date", said: "date with Ravi at 7:30", title: "Date", place: "food", start: "19:30" },
        with: ["Ravi"],
      },
    ],
  });
  expect(made.people.find(({ name }) => name === "Ravi")).toMatchObject({ side: "home", met: true });

  const [car, laptop] = ["My car just died", "the demo laptop is at the office"];
  const read = {
    news: [
      { what: "noRide", said: car, why: `Your car just died and ${laptop}.`, things: ["pitch", "date"] },
    ],
    things: [{ key: "laptop", said: laptop, title: "Demo laptop at the office", place: "work" }],
  };
  const seen = await tell(day, "trouble", `${car} and ${laptop}`, read, read);
  expect(seen.day.troubles).toEqual([
    { says: car, acts: true },
    { says: laptop, acts: false },
  ]);
  expect(seen.questions.map(({ says }) => says).join()).not.toMatch(/laptop/);
});

test("the day you get is the day you saw while you typed, whatever the model makes of the same words", async () => {
  const text =
    "9 standup, 10:30 vet with the dog, pick up Nora from school at 3:30, I need to get to my sister's rehearsal dinner by 5. My sitter cancelled";
  const day = await blank();
  const shown = understand(text, (await a.view(day)).day).day;
  const read = {
    people: [{ name: "Nora", role: "child", side: "home" }],
    things: [
      {
        key: "vet",
        said: "10:30 vet with the dog",
        title: "Vet with the dog",
        place: "clinic",
        start: "10:30",
      },
      {
        ...{ key: "dinner", said: "I need to get to my sister's rehearsal dinner by 5" },
        ...{ title: "Rehearsal dinner with sister", place: "food", start: "15:00" },
      },
    ],
    news: [
      {
        ...{ what: "minding", said: "My sitter cancelled", why: "Your sitter cancelled." },
        ...{ with: ["the dog", "Nora"], from: "9:00", until: "21:00" },
      },
    ],
  };
  const { day: made, choice } = await tell(day, "day", text, read, read);
  for (const what of ["people", "things", "blocks", "wrong", "troubles"] as const)
    expect(made[what]).toEqual(shown[what]);
  expect(startOf({ day: made } as Awaited<ReturnType<App["view"]>>, "Your sister's rehearsal dinner")).toBe(
    17 * 60,
  );
  expect(choice).toBeNull();
});

test("an errand without an hour gets the one you say, or any that is free, and stays what it was", async () => {
  const text = "standup 9 to 10, take the parcel to the post office";
  const read = {
    things: [
      {
        ...{ key: "standup", said: "standup 9 to 10", title: "Standup", place: "work" },
        start: "09:00",
        end: "10:00",
      },
      {
        key: "parcel",
        said: "take the parcel to the post office",
        title: "Take the parcel to the post office",
        place: "shop",
      },
    ],
  };
  for (const [says, hours] of [
    ["4 to 5 pm", [16, 17]],
    [ANY_TIME, null],
    ["I don't mind", null],
  ] as const) {
    const day = await blank();
    const { questions } = await tell(day, "day", text, read);
    expect(questions).toHaveLength(1);
    await a.t.mutation(api.shocks.tell, { day, visitor: ME, text: says, answers: questions[0]!.says });
    const seen = await whenRead(day),
      parcel = seen.day.things.find(({ title }) => /parcel/.test(title))!;
    expect(seen.questions, says).toEqual([]);
    expect(seen.unsure, says).toEqual([]);
    expect(parcel.place, says).toBe("shop");
    if (hours) expect([parcel.start / 60, parcel.end / 60]).toEqual(hours);
    else expect(problems({ ...seen.day, minute: -1 }), says).toEqual([]);
  }
});

test("a reading that never ends is given up, and the day says so", async () => {
  const day = await blank();
  vi.stubGlobal("fetch", () => new Promise(() => {}));
  await a.t.mutation(api.words.read.intoDay, { day, visitor: ME, text: COURT });
  expect((await a.view(day)).reading).toBe(true);
  const reading = await a.t.run(async (ctx) => (await ctx.db.query("readings").first())!._id);
  await a.t.mutation(internal.words.read.unread, { reading });
  expect(await a.view(day)).toMatchObject({ reading: false, unsure: [TOOK_TOO_LONG], questions: [] });
});

test("two errands left to us never land on the same hour", async () => {
  const text = "shift till 12:30, swim meet at 2, buy groceries, walk the dog";
  const day = await blank();
  await tell(day, "day", text, {
    things: [
      { key: "shift", said: "shift till 12:30", title: "Shift", place: "work", end: "12:30" },
      { key: "swim", said: "swim meet at 2", title: "Swim meet", place: "pool", start: "14:00" },
      { key: "shop", said: "buy groceries", title: "Buy groceries", place: "shop" },
      { key: "dog", said: "walk the dog", title: "Walk the dog", place: "park" },
    ],
  });
  for (let left = (await a.view(day)).questions; left.length; left = (await whenRead(day)).questions)
    await a.t.mutation(api.shocks.tell, { day, visitor: ME, text: ANY_TIME, answers: left[0]!.says });
  const { day: made } = await a.view(day);
  expect(made.things).toHaveLength(4);
  expect(problems({ ...made, minute: -1 })).toEqual([]);
});

test("an errand on the day and the hours of a helper are no trouble that is still to solve, and a lost voice is", async () => {
  const text =
    "recital at 3:30, my ex works till 4, the lead has lost her voice, call the pharmacy before they shut at 5";
  const { day } = await tell(await blank(), "day", text, {
    people: [{ name: "ex", role: "adult", side: "home" }],
    things: [
      { key: "recital", said: "recital at 3:30", title: "Recital", place: "stage", start: "15:30" },
      {
        ...{ key: "call", said: "call the pharmacy before they shut at 5", title: "Call the pharmacy" },
        ...{ place: "online", by: "17:00" },
      },
    ],
    news: ["my ex works till 4", "the lead has lost her voice"].map((said) => ({
      ...{ what: "nothing", said, why: said },
    })),
  });
  expect(day.troubles?.filter(({ acts }) => !acts).map(({ says }) => says)).toEqual([
    "the lead has lost her voice",
  ]);
});
