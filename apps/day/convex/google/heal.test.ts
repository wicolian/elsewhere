// @vitest-environment edge-runtime
// The eight start by themselves: how often, for whom, how long their plans wait, and that nothing else happens.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../_generated/api";
import { FakeComposio } from "../../scripts/fake-composio";
import { app, HOUR, ME, MORNING, STRANGER } from "../test.setup";
import type { App } from "../test.setup";

const MINUTE = 60_000,
  MIDNIGHT = MORNING - 8 * HOUR;
let a: App, ann: ReturnType<App["t"]["withIdentity"]>, google: FakeComposio;

beforeEach(async () => {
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
    })!;
    return new Response(JSON.stringify(answer.data), { status: answer.status });
  });
  const back = "http://localhost:5273/days";
  const { url } = await ann.action(api.google.calendar.connect, { what: "calendar", back });
  const proof = new URL(google.consent(url.split("/").at(-1)!)).searchParams.get("arrived")!;
  await ann.action(api.google.calendar.arrived, { proof });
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
/** Somebody opens the page, and what follows from it has the time to happen. */
const arrive = async () => {
  await ann.mutation(api.google.sync.here, { zone: "UTC" });
  await a.pass(12_000, 500);
};
const news = (who: Pick<typeof ann, "query"> = ann) => who.query(api.google.heal.news, {});
const asksMade = () => a.t.run(async (ctx) => (await ctx.db.query("asks").collect()).length);

test("a sync that breaks today has eight plans waiting, for its owner only, a few times a day, and nothing leaves", async () => {
  google.add({ id: "pitch", ...span(11, 12), summary: "Big pitch" });
  google.add({ id: "bank", ...span(14, 15), summary: "Call the bank" });
  await arrive();
  expect(await news()).toEqual([]);

  google.change("bank", span(11, 12));
  vi.advanceTimersByTime(4 * MINUTE);
  await arrive();
  const [now] = await news();
  expect(now).toMatchObject({ state: "ready", at: 11 * 60 });
  expect(now!.fixes).toBeGreaterThan(1);
  expect(await news(a.t.withIdentity({ tokenIdentifier: "workos|ben", subject: "ben" }))).toEqual([]);
  expect(await news(a.t)).toEqual([]);
  expect(await a.t.run((ctx) => ctx.db.query("letters").collect())).toEqual([]);
  expect([google.patches, google.inserts, google.mails]).toEqual([[], [], []]);

  // It moves back and forth all morning. After a few times they have to ask for themselves.
  const counts = new Set<string>();
  for (let n = 0; n < 4; n++) {
    google.change("bank", span(11 + ((n % 2) + 1) / 4, 12));
    vi.advanceTimersByTime(4 * MINUTE);
    await arrive();
    counts.add((await news())[0]!.state);
  }
  expect([...counts]).toEqual(["ready", "yours"]);
});

test("tomorrow is rehearsed once, in the evening, by rules, and the fixes are still there in the morning", async () => {
  vi.stubEnv("AGENT_MODEL", "pretend");
  google.add({ id: "pitch", ...span(39, 40), summary: "Big pitch" });
  google.add({ id: "bank", ...span(39, 40), summary: "Call the bank" });
  await arrive();
  expect([await news(), await asksMade()]).toEqual([[], 0]);

  vi.setSystemTime(MIDNIGHT + 19 * HOUR);
  await arrive();
  const [evening] = await news();
  expect(evening).toMatchObject({ midnight: MIDNIGHT + 24 * HOUR, state: "ready", at: 15 * 60 });
  expect(
    await a.t.run(async (ctx) => (await ctx.db.query("agents").collect()).map(({ mode }) => mode)),
  ).toEqual(Array(8).fill("rules"));
  vi.advanceTimersByTime(4 * MINUTE);
  await arrive();
  expect(await asksMade()).toBe(1);

  vi.advanceTimersByTime(13 * HOUR);
  await a.t.finishInProgressScheduledFunctions();
  // The same news. Only the clock in the day has moved on.
  expect(await news()).toEqual([{ ...evening, look: expect.anything() }]);
  const ask = (await ann.query(api.ask.current, { day: evening!.day }))!;
  const { agents } = await ann.query(api.ask.view, { ask });
  const { world } = agents.find(({ problems, rank }) => rank !== null && !problems.length)!;
  expect(await ann.mutation(api.ask.keep, { world })).toMatchObject({ ok: true });
  expect(await news()).toEqual([]);
});

test("the made-up calendar breaks and heals for a visitor, stays theirs, and asks and tells no calendar", async () => {
  const asked = google.reads.length;
  const day = await a.t.mutation(api.google.pretend.start, { visitor: ME });
  await expect(a.t.mutation(api.google.pretend.move, { day, visitor: STRANGER })).rejects.toThrow();
  await a.t.mutation(api.google.pretend.move, { day, visitor: ME });
  await a.pass(12_000, 500);
  const { day: broken, choice } = await a.view(day);
  expect([broken.wrong, choice]).toEqual(["Big pitch moved to 3 pm.", null]);
  const ask = (await a.t.query(api.ask.current, { day, visitor: ME }))!;
  const { state, agents } = await a.t.query(api.ask.view, { ask, visitor: ME });
  expect(state).toBe("ready");
  expect(agents.filter(({ problems }) => !problems.length).length).toBeGreaterThan(1);
  expect(google.reads.length).toBe(asked);

  // Whoever signs in afterwards takes the day along, and still no calendar has anything to do with it.
  await ann.mutation(api.account.claim, { visitor: ME });
  await arrive();
  expect(await a.t.run((ctx) => ctx.db.query("events").collect())).toEqual([]);
  expect(await ann.query(api.google.calendar.due, { day })).toMatchObject({ changes: [], waiting: [] });
  expect((await ann.query(api.google.sync.state, {}))!.days).not.toContain(day);
  vi.stubEnv("CALENDAR_SYNC", "");
  await expect(a.t.mutation(api.google.pretend.start, { visitor: ME })).rejects.toThrow();
});
