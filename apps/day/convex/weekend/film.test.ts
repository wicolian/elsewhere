// @vitest-environment edge-runtime
// A film from the front page costs money and says what a visitor typed, so it is Mia's alone, counted, and gone with the weekend.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../_generated/api";
import { app, ME, MORNING, refusal } from "../test.setup";
import type { App } from "../test.setup";

const MIA = "the-phone-of-mia-0123456789",
  DAD = "the-phone-of-dad-0123456789",
  SOUP = "Dad, will you teach Leo your soup?";
let a: App;
/** Hedra answers nothing at all when it is down. */
let isDown: boolean;
beforeEach(async () => {
  isDown = false;
  vi.useFakeTimers({ now: MORNING });
  vi.stubEnv("HEDRA_API_KEY", "test");
  vi.stubEnv("APP_ORIGIN", "https://day.test");
  vi.stubGlobal("fetch", async (to: URL | string) => {
    const path = String(to);
    if (isDown) return new Response(null, { status: 503 });
    if (/toy-|\.mp4/.test(path)) return new Response(new Blob(["film"]));
    if (path.endsWith("/status")) return Response.json({ status: "COMPLETED" });
    if (path.endsWith("/files")) return Response.json({ url: "https://hedra.test/face" });
    if (path.includes("/models/")) return Response.json({ job_id: "job" });
    return Response.json({
      outputs: [{ asset_id: "a", url: "https://hedra.test/a.mp4", duration_ms: 5_000 }],
    });
  });
  a = app();
  await a.t.mutation(api.weekend.open.start, { visitor: ME, mia: MIA, dad: DAD });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const make = (says = SOUP, seat = MIA) =>
  a.t.mutation(api.weekend.film.make, { seat, visitor: ME, toy: "pink", says });
const last = (seat = MIA) => a.t.query(api.weekend.film.last, { seat });
const shot = async () => {
  await vi.advanceTimersByTimeAsync(10_000);
  await a.pass(500);
};
const files = () => a.t.run(async (ctx) => (await ctx.db.system.query("_storage").collect()).length);

test("Mia sends a toy: Dad's side never sees it, a second tap is no second film, and it goes with the weekend", async () => {
  expect(await refusal(make(SOUP, DAD))).toMatch(/Only Mia/);
  expect(await make()).toBe(await make());
  expect(await last()).toMatchObject({ state: "making", says: SOUP, url: null });
  await shot();
  expect(await last()).toMatchObject({ state: "ready", url: expect.any(String) });
  expect(await last(DAD)).toBeNull();
  expect(await files()).toBe(1);

  await vi.advanceTimersByTimeAsync(3 * 24 * 60 * 60_000);
  await a.pass(2_000);
  expect(await files()).toBe(0);
});

test("two films a day, and more words than one breath are refused before they cost anything", async () => {
  expect(await refusal(make("a".repeat(91)))).toMatch(/one breath/);
  await make();
  await shot();
  await make("And bread?");
  await shot();
  expect(await refusal(make("And cake?"))).toMatch(/Two films a day.*Dad still hears it/);
  expect(await files()).toBe(2);
});

test("when Hedra is down, the page gets to know, so Dad can hear it without a film", async () => {
  isDown = true;
  await make();
  await vi.advanceTimersByTimeAsync(200_000);
  await a.pass(500);
  expect(await last()).toMatchObject({ state: "failed", says: SOUP, url: null });
});
