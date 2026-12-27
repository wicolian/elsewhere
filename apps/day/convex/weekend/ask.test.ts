// @vitest-environment edge-runtime
// A toy that goes to a real person outlives the weekend it was made in, and its link is all that anybody needs to answer. So the
// link opens that one question, takes one answer, passes on no dirt, and dies after a week with everything behind it.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Id } from "../_generated/dataModel";
import { api } from "../_generated/api";
import { app, ME, MORNING, refusal } from "../test.setup";
import type { App } from "../test.setup";

const MIA = "the-phone-of-mia-0123456789",
  DAD = "the-phone-of-dad-0123456789",
  DAY = 24 * 60 * 60_000,
  SOUP = "Will you teach Leo your soup?";
let a: App;
beforeEach(async () => {
  vi.useFakeTimers({ now: MORNING });
  vi.stubEnv("HEDRA_API_KEY", "test");
  vi.stubEnv("ELEVENLABS_API_KEY", "test");
  // Hedra is away: the toy goes out with its voice alone.
  vi.stubGlobal("fetch", async (to: URL | string) =>
    String(to).includes("elevenlabs") ? new Response("voice") : new Response(null, { status: 503 }),
  );
  a = app();
  await a.t.mutation(api.weekend.open.start, { visitor: ME, mia: MIA, dad: DAD });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const make = (says = SOUP) =>
  a.t.mutation(api.weekend.film.make, { seat: MIA, visitor: ME, toy: "pink", says });
const link = (film: Id<"weekendFilms">, seat = MIA) => a.t.mutation(api.weekend.ask.link, { seat, film });
const view = (token: string) => a.t.query(api.weekend.ask.view, { token });
const reply = (token: string, says = "", yes = true) =>
  a.t.mutation(api.weekend.ask.reply, { token, yes, says });
const pass = async (ms: number) => {
  await vi.advanceTimersByTimeAsync(ms);
  await a.pass(500);
};
const files = () => a.t.run(async (ctx) => (await ctx.db.system.query("_storage").collect()).length);

test("one link, one question, one answer", async () => {
  const film = await make();
  await pass(1_000);
  expect(await refusal(link(film, DAD))).toMatch(/gone home/);
  const token = await link(film);
  expect(await link(film)).toBe(token);
  expect(await view("no-such-toy")).toBeNull();
  expect(await view(token)).toMatchObject({ says: SOUP, voice: expect.any(String), answer: null });

  await reply(token, "only if there is cake");
  expect((await view(token))?.answer).toMatchObject({ yes: true, aloud: "Yes! Only if there is cake." });
  expect(await refusal(reply(token, "", false))).toMatch(/your answer already/);
});

test("neither side can make a toy swear", async () => {
  expect(await refusal(make("Fuck off, Dad"))).toMatch(/nicer words/);
  const token = await link(await make());
  expect(await refusal(reply(token, "go to hell you b1tch"))).toMatch(/nicer words/);
  expect((await view(token))?.answer).toBeNull();
});

test("it is still there when the weekend is over, and gone with its voice after a week", async () => {
  const token = await link(await make());
  await pass(1_000);
  await make("This one stays at home?");
  await pass(1_000);
  expect(await files()).toBe(2);
  await pass(3 * DAY);
  expect(await view(token)).toMatchObject({ says: SOUP });
  expect(await files()).toBe(1);
  await pass(4 * DAY);
  expect(await view(token)).toBeNull();
  expect(await files()).toBe(0);
});
