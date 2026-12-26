// @vitest-environment edge-runtime
// What went wrong stays with the day in somebody's own words, so only they may read it.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import { app, HOUR, ME, MORNING } from "./test.setup";

/** The rules make all eight plans here. */
vi.mock("./think", async () => {
  const { internalActionGeneric } = await import("convex/server");
  const silence = internalActionGeneric({ handler: async () => {} });
  return { work: silence, warmUp: silence };
});

beforeEach(() => void vi.useFakeTimers({ now: MORNING }));
afterEach(() => void vi.useRealTimers());

test("a trouble that no plan solves is marked on all eight, and a guest reads none of it", async () => {
  const a = app(),
    midnight = Date.now() - 8 * HOUR;
  const day = await a.t.mutation(api.days.start, { visitor: ME, midnight });
  const text = "pitch at 2:30, dinner with Jo at 7. I have a migraine and the demo laptop is at the office";
  await a.t.mutation(api.words.read.intoDay, { day, visitor: ME, text });
  expect((await a.view(day)).day.troubles).toEqual([
    { says: "I have a migraine", acts: true },
    { says: "the demo laptop is at the office", acts: false },
  ]);

  const { agents } = await a.plans(day);
  expect(agents).toHaveLength(8);
  for (const { unsolved } of agents) expect(unsolved).toContain("the demo laptop is at the office");
  expect(agents.some(({ unsolved }) => !unsolved.includes("I have a migraine"))).toBe(true);

  const share = (await a.t.mutation(api.days.share, { day, visitor: ME }))!;
  expect((await a.view(day, { share })).day).not.toHaveProperty("troubles");
  const ask = (await a.t.query(api.ask.current, { day, share }))!;
  const seen = await a.t.query(api.ask.view, { ask, share });
  expect(seen.agents.map(({ unsolved }) => unsolved)).toEqual(Array(8).fill([]));
});
