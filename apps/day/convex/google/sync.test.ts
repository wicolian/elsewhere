// @vitest-environment edge-runtime
// A calendar that is followed: whose it is, when it stops, what it may not undo, and how often it may ask.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { FakeComposio } from "../../scripts/fake-composio";
import { app, HOUR, MORNING } from "../test.setup";
import type { App } from "../test.setup";

const MINUTE = 60_000,
  MIDNIGHT = MORNING - 8 * HOUR;
type Person = ReturnType<App["t"]["withIdentity"]>;
let a: App, ann: Person, google: FakeComposio;

beforeEach(() => {
  vi.useFakeTimers({ now: MORNING });
  const names = {
    COMPOSIO_API_KEY: "pretend-key",
    COMPOSIO_CALENDAR_AUTH: "ac_calendar",
    APP_ORIGIN: "http://localhost:5273",
    CALENDAR_SYNC: "on",
  };
  for (const [name, value] of Object.entries(names)) vi.stubEnv(name, value);
  a = app();
  ann = a.t.withIdentity({ tokenIdentifier: "workos|ann", subject: "ann" });
  google = new FakeComposio();
  vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
    const url = new URL(input);
    const answer = google.answer({
      method: init.method!,
      path: url.pathname.replace("/api/v3.1", ""),
      query: url.searchParams,
      headers: init.headers as Record<string, string>,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    });
    if (!answer) throw new DOMException("The operation timed out", "TimeoutError");
    return new Response(JSON.stringify(answer.data), { status: answer.status });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const span = (from: number, until: number) => ({
  start: { dateTime: new Date(MIDNIGHT + from * HOUR).toISOString(), timeZone: "UTC" },
  end: { dateTime: new Date(MIDNIGHT + until * HOUR).toISOString(), timeZone: "UTC" },
});
async function connect(who = ann) {
  const { url } = await who.action(api.google.calendar.connect, {
    what: "calendar",
    back: "http://localhost:5273/days",
  });
  const proof = new URL(google.consent(url.split("/").at(-1)!)).searchParams.get("arrived")!;
  await who.action(api.google.calendar.arrived, { proof });
}
const arrive = async (who = ann) => {
  await who.mutation(api.google.sync.here, { zone: "UTC" });
  await a.pass(500);
};
/** Some minutes later, the way the crons do it. */
const later = async (minutes = 4) => {
  vi.advanceTimersByTime(minutes * MINUTE);
  await a.t.mutation(internal.google.sync.poll, {});
  await a.pass(500);
};
const state = (who = ann) => who.query(api.google.sync.state, {});
const daysOf = async (who = ann) => (await state(who))!.days;
const thingsOf = async (day: Id<"days">, who = ann) =>
  (await who.query(api.days.view, { day })).day.things
    .filter((one) => one.state === "on")
    .sort((x, y) => x.start - y.start)
    .map(({ title, start }) => `${title} ${start / 60}`);
/** Ann's calendar for today and tomorrow, followed. */
async function followed(): Promise<[Id<"days">, Id<"days">]> {
  google.add({ id: "pitch", ...span(11, 12), summary: "Big pitch" });
  google.add({ id: "gym", ...span(18, 19), summary: "Gym" });
  google.add({ id: "bank", ...span(33, 34), summary: "Call the bank" });
  await connect();
  await arrive();
  return (await daysOf()) as [Id<"days">, Id<"days">];
}

test("a day follows what moves, comes and goes, keeps what you changed here, and writes nothing to Google", async () => {
  const [today, tomorrow] = await followed();
  expect(await thingsOf(today)).toEqual(["Big pitch 11", "Gym 18"]);
  expect(await thingsOf(tomorrow)).toEqual(["Call the bank 9"]);

  await ann.mutation(api.levers.move, { day: today, thing: "gym", start: 20 * 60 });
  google.change("pitch", span(14, 15));
  google.change("gym", span(17, 18));
  google.change("bank", { status: "cancelled" });
  google.add({ id: "dentist", ...span(9, 10), summary: "Dentist" });
  await later();
  expect(await thingsOf(today)).toEqual(["Dentist 9", "Big pitch 14", "Gym 20"]);
  expect(await thingsOf(tomorrow)).toEqual([]);
  // What you did here still is yours to write, and it is told from where the gym is now.
  expect((await ann.query(api.google.calendar.due, { day: today }))!.changes).toEqual([
    { thing: "gym", says: "Gym moves from 5 pm to 8 pm." },
  ]);
  google.change("gym", { status: "cancelled" });
  await later();
  expect(await thingsOf(today)).toEqual(["Dentist 9", "Big pitch 14", "Gym 20"]);
  expect([google.patches, google.inserts, google.mails]).toEqual([[], [], []]);
});

test("only the account that connected it sees it, and off, disconnected, revoked or not switched on here means nobody asks", async () => {
  const [today] = await followed();
  const ben = a.t.withIdentity({ tokenIdentifier: "workos|ben", subject: "ben" });
  await arrive(ben);
  expect(await state(ben)).toBeNull();
  await expect(ben.query(api.days.view, { day: today })).rejects.toThrow();
  expect(await ben.query(api.account.days, {})).toEqual([]);

  const isQuiet = async () => {
    const before = google.reads.length;
    google.change("pitch", span(15, 16));
    await arrive();
    await later();
    expect(google.reads.length).toBe(before);
    expect(await thingsOf(today)).toEqual(["Big pitch 11", "Gym 18"]);
  };
  await ann.mutation(api.google.sync.turn, { on: false, zone: "UTC" });
  await isQuiet();
  google.change("pitch", span(11, 12));
  await ann.mutation(api.google.sync.turn, { on: true, zone: "UTC" });
  await a.pass(500);
  vi.stubEnv("CALENDAR_SYNC", "");
  await isQuiet();
  vi.stubEnv("CALENDAR_SYNC", "on");
  await ann.mutation(api.google.calendar.disconnect, { what: "calendar" });
  await isQuiet();

  await connect();
  for (const one of google.connections.values()) one.status = "REVOKED";
  await arrive();
  expect(await state()).toBeNull();
  await isQuiet();
  expect(await a.t.run((ctx) => ctx.db.query("syncs").collect())).toEqual([]);
});

test("what was read before you wrote to your calendar does not undo it", async () => {
  const [today] = await followed();
  await ann.mutation(api.levers.move, { day: today, thing: "gym", start: 20 * 60 });
  const answer = google.answer.bind(google);
  google.answer = (asked) => {
    const said = answer(asked);
    // While Google's list is on its way to us, somebody presses the button.
    if (JSON.stringify(asked.body ?? "").includes("timeMin")) {
      google.answer = answer;
      writing = ann.action(api.google.calendar.write, { day: today });
      return new Promise((done) => void writing!.then(() => done(said))) as never;
    }
    return said;
  };
  let writing: Promise<unknown> | undefined;
  vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
    const url = new URL(input);
    const said = await google.answer({
      method: init.method!,
      path: url.pathname.replace("/api/v3.1", ""),
      query: url.searchParams,
      headers: init.headers as Record<string, string>,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    });
    return new Response(JSON.stringify(said!.data), { status: said!.status });
  });
  await later(61);
  await writing;
  expect(google.patches).toHaveLength(1);
  expect(await thingsOf(today)).toEqual(["Big pitch 11", "Gym 20"]);
  await later(61);
  expect(await thingsOf(today)).toEqual(["Big pitch 11", "Gym 20"]);
  expect((await ann.query(api.google.calendar.due, { day: today }))!).toMatchObject({
    changes: [],
    written: 1,
  });
});

test("what you typed before you brought your calendar in is the same thing as its event, once", async () => {
  const day = await a.ownDay(ann);
  google.add({ id: "bank", ...span(10, 11), summary: "Call the bank" });
  await connect();
  await ann.action(api.google.calendar.bring, { day, zone: "UTC" });
  await arrive();
  expect(await daysOf()).toEqual([day]);
  expect(await thingsOf(day)).toEqual(["Call the bank 10"]);
  google.change("bank", span(20, 21));
  await later();
  expect(await thingsOf(day)).toEqual(["Call the bank 20"]);
  // And there is nothing left to put into the calendar.
  expect(await ann.query(api.google.adding.open, { day })).toEqual({ fresh: [], added: 0 });
});

test("a day it made goes when it is over, unless somebody did anything with it", async () => {
  const [today, tomorrow] = await followed();
  await ann.mutation(api.levers.move, { day: today, thing: "gym", start: 20 * 60 });
  // They come back every day, and what is long over is cleared away.
  for (let n = 0; n < 5; n++) {
    vi.advanceTimersByTime(24 * HOUR);
    await arrive();
  }
  const left = (await ann.query(api.account.days, {})).map(({ day }) => day);
  expect(left).toContain(today);
  expect(left).not.toContain(tomorrow);
});

test("there is an end to how often it asks, and nobody is followed who has stopped coming", async () => {
  await followed();
  // The page stays open all day.
  for (let n = 0; n < 200; n++) {
    google.change("pitch", span(11 + (n % 2), 12 + (n % 2)));
    await ann.mutation(api.google.sync.here, { zone: "UTC" });
    await later();
  }
  // 60 to begin with, and 100 a day after that.
  expect(google.reads.length).toBeLessThanOrEqual(60 + 100);
  expect(google.reads.length).toBeGreaterThan(60);

  await later(4 * 24 * 60);
  await later(4 * 24 * 60);
  const before = google.reads.length;
  for (let n = 0; n < 10; n++) await later(60);
  expect(google.reads.length).toBe(before);
});

test("a night train, an all-day event, a no, a full day and a list in pages come out the same however often it looks", async () => {
  google.pageSize = 7;
  google.add({ id: "train", ...span(-2, 1), summary: "Night train" });
  google.add({ id: "party", ...span(23, 26), summary: "Party" });
  google.add({
    id: "holiday",
    start: { date: "2026-12-26" },
    end: { date: "2026-12-27" },
    summary: "Holiday",
  });
  const me = { self: true, email: "me@example.com" };
  google.add({
    id: "no",
    ...span(9, 10),
    summary: "Talk",
    attendees: [{ ...me, responseStatus: "declined" }],
  });
  for (let n = 0; n < 24; n++)
    google.add({ id: `many${n}`, ...span(8 + n / 4, 8 + n / 4 + 0.25), summary: `Meeting ${n + 1}` });
  await connect();
  await arrive();
  const [today] = await daysOf();
  const whole = () => ann.query(api.days.view, { day: today! });
  const { day } = await whole();
  expect(day.things).toHaveLength(24);
  expect(day.things.map(({ title }) => title)).not.toContain("Talk");
  expect(day.blocks.map(({ why }) => why)).toEqual(["Night train goes on until 1 am."]);
  expect((await state())!.noRoom).toBe("There was no room for one more. A day holds 24 things at most.");
  await later(61);
  await later(61);
  expect((await whole()).day.blocks).toEqual(day.blocks);
  expect((await whole()).day.things).toEqual(day.things);
  // The train is on time after all.
  google.change("train", span(-2, -1));
  await later(31);
  expect((await whole()).day.blocks).toEqual([]);
});
