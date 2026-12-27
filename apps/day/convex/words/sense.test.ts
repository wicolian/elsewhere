// @vitest-environment node
// Once a day is read somebody with common sense looks at it. Mastra and the app are the real ones, only the model at the other
// end of the line is not. What it answers here is what one did answer to these words.
import { plan, problems, TEMPERS } from "day-rules";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import "./careful";
import { answer } from "../../scripts/fake-model";
import { app, HOUR, ME, MODEL_URL, switchOnModel } from "../test.setup";
import type { App } from "../test.setup";

let a: App, answers: Record<string, object | undefined>, said: string[], switchOff: () => void;
beforeEach(() => {
  a = app();
  [answers, said] = [{}, []];
  vi.stubEnv("READER_MODEL", "pretend");
  vi.stubEnv("SENSE_MODEL", "pretend");
  switchOff = switchOnModel();
  vi.stubGlobal("fetch", async (to: unknown, init: RequestInit) => {
    if (!String(to).startsWith(MODEL_URL)) throw new Error("Nobody lives there");
    const { tools } = JSON.parse(String(init.body)) as { tools: { function: { name: string } }[] },
      { name } = tools[0]!.function;
    return answers[name] ? calls(name, answers[name]) : new Response("busy", { status: 400 });
  });
  for (const how of ["log", "info", "warn", "error", "debug"] as const)
    vi.spyOn(console, how).mockImplementation((...all) => void said.push(all.join(" ")));
});
afterEach(() => {
  switchOff();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const calls = (name: string, args: object) =>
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
            { id: "call_0", type: "function", function: { name, arguments: JSON.stringify(args) } },
          ],
        },
      },
    ],
  });

type Knows = {
  minutes: number;
  can?: string[];
  wait?: string;
  move?: string;
  hit?: boolean;
  [more: string]: unknown;
};
/** `knows` is in the order of the day, as the list is that they are shown. */
async function typed(
  text: string,
  read: { people?: object[]; things: object[]; news?: object[]; questions?: object[] },
  knows: Knows[] | null,
  more = {},
) {
  answers = {
    write: { people: [], news: [], questions: [], ...read },
    tell: knows
      ? {
          things: knows.map((one, i) => ({ n: i + 1, can: [], wait: "no", move: "no", hit: false, ...one })),
          ...{ out: [], worth: [], missing: [], ...more },
        }
      : undefined,
  };
  const day: Id<"days"> = await a.t.mutation(api.days.start, {
    visitor: ME,
    midnight: Date.now() - 6 * HOUR,
  });
  await a.t.mutation(api.words.read.intoDay, { day, visitor: ME, text });
  const seen = await vi.waitFor(
    async () => {
      const now = await a.view(day);
      expect(now.reading).toBe(false);
      return now;
    },
    { timeout: 10_000, interval: 50 },
  );
  return { id: day, seen };
}
type Seen = Awaited<ReturnType<typeof typed>>["seen"]["day"];
const find = ({ things }: Seen, title: RegExp) =>
  things.find((one) => title.test(one.title) && one.state === "on");
const eight = (day: Seen) => TEMPERS.map(({ key }) => plan({ ...day, minute: 6 * 60 }, key).day);

const NIGHT =
  "8:00 to 14:00 sleep, I work nights. 17:00 my dentist. The gas inspector comes between 11:00 and 12:00 and an adult must open the door. My wife works 7:30 to 19:00. Mrs Halina from downstairs is home all day and she has our key.";
const NIGHT_READ = {
  people: [
    { name: "Wife", role: "adult", side: "home", from: "19:00" },
    { name: "Mrs Halina", role: "adult", side: "home" },
  ],
  things: [
    { key: "sleep", said: "8:00 to 14:00 sleep", title: "Sleep", place: "home", start: "8:00", end: "14:00" },
    {
      ...{ key: "gas", said: "The gas inspector comes between 11:00 and 12:00", title: "Gas inspector" },
      ...{ place: "home", start: "11:00", end: "12:00", fixed: true },
    },
    { key: "dentist", said: "17:00 my dentist", title: "Dentist", place: "clinic", start: "17:00" },
  ],
};

test("the neighbour opens the door to the gas man, for as long as he may come, and your sleep and your dentist stay yours", async () => {
  const { seen } = await typed(NIGHT, NIGHT_READ, [
    { minutes: 360 },
    { minutes: 15, can: ["Mrs Halina"], window: true },
    { minutes: 30, wait: "yes" },
  ]);
  const gas = find(seen.day, /gas/i)!;
  expect([gas.start, gas.end]).toEqual([11 * 60, 12 * 60]);
  expect(problems(seen.day)).toHaveLength(1);
  const halina = seen.day.people.find(({ name }) => name === "Mrs Halina")!.key;
  for (const day of eight(seen.day)) {
    expect(problems(day)).toEqual([]);
    expect(find(day, /gas/i)?.doer).toBe(halina);
    expect(find(day, /sleep/i)).toMatchObject({ doer: "you", start: 8 * 60, end: 14 * 60 });
  }
});

test("when nobody with common sense answers, the day is what was read, and nothing they said is in the log", async () => {
  const { seen } = await typed(NIGHT, NIGHT_READ, null);
  expect(seen.day.things.map(({ title, start }) => [title, start / 60])).toEqual([
    ["Sleep", 8],
    ["Gas inspector", 11],
    ["Dentist", 17],
  ]);
  expect(said.join()).not.toMatch(/gas|halina|dentist/i);
});

const TWO_TOWNS =
  "Nan's funeral is 1pm in Whangarei, and my best friend Tess is getting married at 2pm in Hamilton and I'm her bridesmaid. It's nearly four hours' drive between them. There's a cup of tea at the hall at 3. The reception starts at 5.30.";

test("a funeral and a wedding in two towns are a choice between the two, and what goes with the one goes with it", async () => {
  const thing = (key: string, title: string, start: string, said: string) => ({
    ...{ key, title, start, said, place: "other", fixed: /funeral|married/.test(said) },
  });
  const { id, seen } = await typed(
    TWO_TOWNS,
    {
      people: [{ name: "Tess", role: "adult", side: "home", helps: false }],
      things: [
        thing("funeral", "Nan's funeral", "13:00", "Nan's funeral is 1pm in Whangarei"),
        thing("wedding", "Tess's wedding", "14:00", "Tess is getting married at 2pm in Hamilton"),
        thing("tea", "Cup of tea at the hall", "15:00", "There's a cup of tea at the hall at 3"),
        thing("reception", "Tess's reception", "17:30", "The reception starts at 5.30"),
      ],
    },
    [
      { minutes: 60, town: "Whangarei" },
      { minutes: 60, town: "Hamilton" },
      { minutes: 60, town: "Whangarei", move: "hard" },
      { minutes: 180, town: "Hamilton" },
    ],
    { apart: 240 },
  );
  const keyOf = (title: RegExp) => find(seen.day, title)!.key;
  expect(seen.choice?.things).toEqual([keyOf(/funeral/), keyOf(/wedding/)]);
  expect(seen.choice?.says).toMatch(/Whangarei.*Hamilton.*4 hours/);

  await a.t.mutation(api.days.giveUp, { day: id, visitor: ME, thing: keyOf(/wedding/) });
  const { choice, day } = await a.view(id);
  expect(choice).toBeNull();
  expect(problems(day)).toEqual([]);
  expect(day.things.filter(({ state }) => state === "on").map(({ title }) => title)).toEqual([
    "Nan's funeral",
    "Cup of tea at the hall",
  ]);
});

test("a bride who lets you off her wedding does not let you off your Nan's funeral", async () => {
  const thing = (key: string, title: string, start: string, said: string) => ({
    ...{ key, title, start, said, place: "other", fixed: true },
  });
  const { id } = await typed(
    TWO_TOWNS,
    {
      people: [{ name: "Tess", role: "adult", side: "home", helps: false }],
      things: [
        thing("funeral", "Nan's funeral", "13:00", "Nan's funeral is 1pm in Whangarei"),
        thing("wedding", "Tess's wedding", "14:00", "Tess is getting married at 2pm in Hamilton"),
        thing("tea", "Cup of tea at the hall", "15:00", "There's a cup of tea at the hall at 3"),
        thing("reception", "Tess's reception", "17:30", "The reception starts at 5.30"),
      ],
    },
    [{ minutes: 60 }, { minutes: 60 }, { minutes: 60 }, { minutes: 180 }],
  );
  answers = {
    write: { people: [], things: [], questions: [], news: [] },
    // Whoever answered took everything before the party off the day.
    tell: { ...{ right: [], helps: [], hours: [], works: [], times: [], opens: [] }, drops: [1, 2, 3] },
  };
  const text = "Tess says she understands and just wants me there for the dancing";
  await a.t.mutation(api.shocks.tell, { day: id, visitor: ME, text });
  const { day } = await vi.waitFor(
    async () => {
      const now = await a.view(id);
      expect(now.reading).toBe(false);
      return now;
    },
    { timeout: 10_000, interval: 50 },
  );
  expect(day.things.filter(({ state }) => state === "on").map(({ title }) => title)).toEqual([
    "Nan's funeral",
    "Cup of tea at the hall",
    "Tess's reception",
  ]);
  // Nobody dances before dinner.
  expect(find(day, /reception/i)!.start).toBe(20 * 60);
});

test("somebody says yes until half past twelve: they do it now, and what a machine made of that hour is not on the day", async () => {
  const { id, seen } = await typed(NIGHT, NIGHT_READ, [
    { minutes: 360 },
    { minutes: 15, can: ["Mrs Halina"], window: true },
    { minutes: 30, wait: "yes" },
  ]);
  const gas = find(seen.day, /gas/i)!,
    halina = seen.day.people.find(({ name }) => name === "Mrs Halina")!.key;
  const text = "Mrs Halina says yes but she has to leave at 12:30";
  answers = {
    write: {
      ...{ people: [], things: [], questions: [] },
      news: [
        {
          ...{ said: "she has to leave at 12:30", why: "The gas inspector comes at 12:30 now." },
          ...{ what: "moved", things: [gas.key], from: "12:30" },
        },
      ],
    },
    tell: {
      ...{ right: [], works: [], times: [], opens: [], drops: [] },
      helps: [{ who: "Mrs Halina", n: 2, how: "does" }],
      hours: [{ who: "Mrs Halina", until: "12:30" }],
    },
  };
  await a.t.mutation(api.shocks.tell, { day: id, visitor: ME, text });
  const { day, unsure, questions } = await vi.waitFor(
    async () => {
      const now = await a.view(id);
      expect(now.reading).toBe(false);
      return now;
    },
    { timeout: 10_000, interval: 50 },
  );
  expect(find(day, /gas/i)).toMatchObject({ doer: halina, start: gas.start, end: gas.end });
  expect([problems(day), unsure, questions]).toEqual([[], [], []]);
  // Nobody asks her for anything after that.
  expect(day.blocks).toContainEqual(expect.objectContaining({ who: halina, from: 12 * 60 + 30 }));
});

test("an ill child is fetched and then looked after, and the grandmother who is free can do both", async () => {
  const { seen } = await typed(
    "I work at the cafe 9 to 3. The nursery rang, Bo has a temperature and somebody has to collect him at 10:45. My mum is free all day.",
    {
      people: [
        { name: "Bo", role: "child", side: "home" },
        { name: "Mum", role: "adult", side: "home" },
      ],
      things: [
        {
          ...{ key: "cafe", said: "I work at the cafe 9 to 3", title: "Work at the cafe", place: "work" },
          ...{ start: "9:00", end: "15:00", fixed: true },
        },
        {
          ...{ key: "fetch", said: "somebody has to collect him at 10:45", title: "Collect Bo from nursery" },
          ...{ place: "school", start: "10:45", with: ["Bo"], fixed: true },
        },
        {
          ...{ key: "mind", said: "Bo has a temperature", title: "Look after Bo", place: "home" },
          ...{ start: "10:45", end: "15:00" },
        },
      ],
    },
    [
      { minutes: 360 },
      { minutes: 15, can: ["Mum"], hit: true },
      // Whoever answered did not think of her here.
      { minutes: 240 },
    ],
  );
  expect(find(seen.day, /look after/i)!.start).toBeGreaterThan(find(seen.day, /collect/i)!.end);
  const days = eight(seen.day);
  for (const day of days) expect(problems(day)).toEqual([]);
  // With her there, most of them leave your work as it was.
  const kept = days.filter((day) => {
    const cafe = find(day, /cafe/i)!;
    return cafe.doer === "you" && cafe.start === 9 * 60 && cafe.end === 15 * 60;
  });
  expect(kept.length).toBeGreaterThan(days.length / 2);
});

test.each([
  ["somebody with common sense missed it", {}],
  ["nobody with common sense answers", null],
])("the hour next to somebody's name counts, also when %s", async (_, seenToo) => {
  const { id, seen } = await typed(
    "My chem exam moved to 11 til 12:30 and I'm on shift at the pharmacy 8 to 1. My coworker Joana owes me a favour.",
    {
      people: [{ name: "Joana", role: "adult", side: "work" }],
      things: [
        {
          ...{ key: "shift", said: "I'm on shift at the pharmacy 8 to 1", title: "Work at the pharmacy" },
          ...{ place: "work", start: "8:00", end: "13:00", fixed: true },
        },
        {
          ...{ key: "exam", said: "My chem exam moved to 11 til 12:30", title: "Chem exam", place: "school" },
          ...{ start: "11:00", end: "12:30", fixed: true },
        },
      ],
    },
    [{ minutes: 300, can: ["Joana"] }, { minutes: 90 }],
  );
  const joana = seen.day.people.find(({ name }) => name === "Joana")!.key;
  answers = {
    write: {
      ...{ people: [], things: [], questions: [] },
      // Whoever read it had it the wrong way round.
      news: [
        {
          ...{ what: "cannot", said: "joana can only come at 10:30", who: "Joana", from: "10:30" },
          why: "Joana can only come at 10:30.",
        },
      ],
    },
    tell: seenToo
      ? { right: [], helps: [], hours: [], works: [], times: [], opens: [], drops: [] }
      : undefined,
  };
  await a.t.mutation(api.shocks.tell, { day: id, visitor: ME, text: "joana can only come at 10:30" });
  const { day, unsure } = await vi.waitFor(
    async () => {
      const now = await a.view(id);
      expect(now.reading).toBe(false);
      return now;
    },
    { timeout: 10_000, interval: 50 },
  );
  expect(unsure).toEqual([]);
  expect(day.blocks).toContainEqual(expect.objectContaining({ who: joana, from: 0, until: 10 * 60 + 30 }));
  // Nobody has her at the counter before she can be there.
  for (const planned of eight(day)) {
    expect(problems(planned)).toEqual([]);
    for (const one of planned.things.filter(({ doer, state }) => doer === joana && state === "on"))
      expect(one.start).toBeGreaterThanOrEqual(10 * 60 + 30);
  }
});

test("a van that is cancelled is a ride that is lost, and the neighbour with a car drives", async () => {
  const { id, seen } = await typed(
    "Interview at 10:30 downtown. I booked the accessible van for 9:30 and they just emailed that its cancelled. My neighbour Dov could drive me in the morning.",
    {
      people: [{ name: "Dov", role: "adult", side: "home" }],
      things: [
        {
          ...{ key: "van", said: "I booked the accessible van for 9:30", title: "Take the accessible van" },
          ...{ place: "home", start: "9:30", fixed: true },
        },
        {
          ...{ key: "interview", said: "Interview at 10:30 downtown", title: "Interview", place: "work" },
          ...{ start: "10:30", fixed: true },
        },
      ],
      // Whoever read it did not know what that changes, and asked.
      questions: [
        {
          about: "they just emailed that its cancelled",
          asks: "What does that change?",
          answers: [
            {
              says: "The interview",
              news: [
                {
                  what: "cannot",
                  said: "they just emailed that its cancelled",
                  things: ["interview"],
                  why: "It is cancelled.",
                },
              ],
            },
            { says: "Nothing", news: [] },
          ],
        },
      ],
    },
    [{ minutes: 40, hit: true, lifts: ["Dov"] }, { minutes: 60 }],
  );
  expect(problems(seen.day)).toHaveLength(1);
  expect(seen.questions).toEqual([]);
  const days = eight(seen.day);
  expect(days.filter((day) => !problems(day).length).length).toBeGreaterThan(days.length / 2);
  // It is still you who goes there.
  for (const day of days) expect(find(day, /interview/i)?.doer ?? "you").toBe("you");

  // He says from when he can. That is a yes, and nobody asks for a taxi any more.
  answers = {
    write: { people: [], things: [], questions: [], news: [] },
    tell: { right: [], helps: [], hours: [], works: [], times: [], opens: [], drops: [] },
  };
  await a.t.mutation(api.shocks.tell, { day: id, visitor: ME, text: "dov cant leave before 9:45" });
  const { day } = await vi.waitFor(
    async () => {
      const now = await a.view(id);
      expect(now.reading).toBe(false);
      return now;
    },
    { timeout: 10_000, interval: 50 },
  );
  expect(problems(day)).toEqual([]);
  expect(find(day, /interview/i)).toMatchObject({
    doer: "you",
    ride: day.people.find(({ name }) => name === "Dov")!.key,
  });
});
