// @vitest-environment node
// What Sentry hears when an action fails. It gets the kind of error and the place, and the app goes on without it.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import "./words/model";
import { app, HOUR, ME, MODEL_URL, refusal, switchOnModel } from "./test.setup";

const SECRET = "Fertility clinic with Maria";
let told: { to: string; key: string; body: string }[], isUp: boolean, switchOff: () => void;
beforeEach(() => {
  [told, isUp] = [[], true];
  vi.stubEnv("ASSEMBLYAI_API_KEY", "wrong");
  switchOff = switchOnModel();
  vi.stubEnv("SENTRY_DSN", "https://key@o1.ingest.example/7");
  vi.stubGlobal("fetch", async (to: unknown, init: RequestInit) => {
    // The provider quotes what it was sent, as some do.
    if (String(to).startsWith(MODEL_URL))
      return Response.json({ error: { message: String(init.body) } }, { status: 400 });
    if (String(to).includes("assemblyai")) return Response.json({ error: "Bad key" }, { status: 401 });
    told.push({
      to: String(to),
      key: new Headers(init.headers).get("x-sentry-auth")!,
      body: String(init.body),
    });
    if (!isUp) throw new TypeError("fetch failed");
    return new Response("{}");
  });
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  switchOff();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("a model that fails eight agents is told once, without the day it was asked about, and the day is still solved", async () => {
  isUp = false;
  const a = app();
  const day = await a.t.mutation(api.days.start, { visitor: ME, midnight: Date.now() - 8 * HOUR });
  for (const title of [SECRET, "Call the bank"])
    await a.t.mutation(api.levers.add, { day, visitor: ME, title, place: "home", start: 600, minutes: 20 });
  const ask = await a.t.mutation(api.ask.start, { day, visitor: ME });
  await vi.waitFor(
    async () => expect((await a.t.query(api.ask.view, { ask, visitor: ME })).state).toBe("ready"),
    { timeout: 20_000, interval: 100 },
  );
  await vi.waitFor(() => expect(told).toHaveLength(1));
  const [{ to, key, body }] = told as [(typeof told)[number]];
  expect(to).toBe("https://o1.ingest.example/api/7/envelope/");
  expect(key).toContain("sentry_key=key");
  const [, item, event] = body.split("\n").map((line) => JSON.parse(line));
  expect(item).toEqual({ type: "event" });
  expect(event).toMatchObject({
    transaction: "think.work",
    exception: { values: [{ type: expect.stringMatching(/_400$/) }] },
  });
  expect(body).not.toMatch(/fertility|maria|bank/i);
});

test("a service that turns us away is told, and a refusal of our own is not", async () => {
  const a = app();
  expect(await refusal(a.t.action(api.voice.token, { visitor: "short" }))).toBeTruthy();
  expect(told).toHaveLength(0);
  expect(await refusal(a.t.action(api.voice.token, { visitor: ME }))).toBe(
    "The microphone service does not answer. Type your day instead.",
  );
  expect(told.map(({ body }) => JSON.parse(body.split("\n")[2]!).exception.values[0])).toMatchObject([
    { type: "http_401", value: "voice.token" },
  ]);
});
