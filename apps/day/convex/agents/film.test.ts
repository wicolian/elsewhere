// @vitest-environment edge-runtime
// A film costs money and says what somebody wrote, so: only for your own day, two a day, and gone with the day.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { GONE } from "../access";
import { app, ME, MORNING, refusal, STRANGER } from "../test.setup";
import type { App } from "../test.setup";

let a: App;
beforeEach(() => {
  vi.useFakeTimers({ now: MORNING });
  vi.stubEnv("HEDRA_API_KEY", "test");
  vi.stubEnv("APP_ORIGIN", "https://day.test");
  vi.stubGlobal("fetch", async (to: URL | string) => {
    const path = String(to);
    if (/toy-blue|\.mp4/.test(path)) return new Response(new Blob(["film"]));
    if (path.endsWith("/status")) return Response.json({ status: "COMPLETED" });
    if (path.endsWith("/files")) return Response.json({ url: "https://hedra.test/face" });
    if (path.includes("/models/")) return Response.json({ job_id: "job" });
    return Response.json({
      outputs: [{ asset_id: "a", url: "https://hedra.test/a.mp4", duration_ms: 5_000 }],
    });
  });
  a = app();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

/** The film looks at its own clock between two questions to Hedra, so time has to pass while it works. */
const shot = async () => {
  await vi.advanceTimersByTimeAsync(10_000);
  await a.pass(500);
};
/** A question to Sam that is out, and the link he answers with. */
const asked = (day: Id<"days">, token: string) =>
  a.t.run(async (ctx) => {
    const text = `Hi Sam. Could you help me? ${token}`;
    const row = { to: "sam", asks: true, about: [], text, drafted: text, state: "sent" as const };
    const letter = await ctx.db.insert("letters", { day, ...row, note: null, at: Date.now() });
    await ctx.db.insert("replies", { day, letter, token });
    return letter;
  });
const film = (letter: Id<"letters">, visitor = ME) =>
  a.t.mutation(api.agents.film.make, { letter, toy: "blue", visitor });
const files = () => a.t.run(async (ctx) => (await ctx.db.system.query("_storage").collect()).length);

test("a toy asks for you: only the owner can have it made, two a day, and it goes with the day", async () => {
  const day = await a.ownDay();
  const letter = await asked(day, "one");
  expect(await refusal(film(letter, STRANGER))).toBe(GONE);

  await film(letter);
  await film(letter); // a second tap is not a second film
  await shot();
  expect(await a.t.query(api.replies.view, { token: "one" })).toMatchObject({ film: { state: "ready" } });
  expect(await files()).toBe(1);

  await film(await asked(day, "two"));
  expect(await refusal(film(await asked(day, "three")))).toMatch(/Two films a day/);
  await shot();
  expect(await files()).toBe(2);

  await a.t.mutation(api.days.forget, { day, visitor: ME });
  await a.pass(2_000);
  expect(await files()).toBe(0);
});

test("a film never stands next to words it does not say", async () => {
  const letter = await asked(await a.ownDay(), "one");
  await film(letter);
  await shot();
  await a.t.run((ctx) => ctx.db.patch("letters", letter, { text: "Hi Sam. Never mind." }));
  expect((await a.t.query(api.replies.view, { token: "one" })).film).toBeNull();
});

test("when Hedra makes no film, the toy still says it", async () => {
  const works = fetch;
  vi.stubGlobal("fetch", async (to: URL | string, how?: RequestInit) =>
    String(to).includes("hedra-avatar") ? new Response(null, { status: 504 }) : await works(to, how),
  );
  const letter = await asked(await a.ownDay(), "one");
  await film(letter);
  await shot();
  const { film: heard } = await a.t.query(api.replies.view, { token: "one" });
  expect(heard).toMatchObject({ state: "ready", url: expect.any(String) });
  expect(await files()).toBe(1);
});

test("when Hedra takes no work at all, the wait ends and the message is still there to answer", async () => {
  vi.stubGlobal("fetch", async () => new Response(null, { status: 402 }));
  const letter = await asked(await a.ownDay(), "one");
  await film(letter);
  await shot();
  const { film: none, ...rest } = await a.t.query(api.replies.view, { token: "one" });
  expect(none).toMatchObject({ state: "failed", url: null });
  expect(JSON.stringify(rest)).toContain("Could you help me?");
  expect(await files()).toBe(0);
});
