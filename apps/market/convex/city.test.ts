import { EVENING_ENDS, newCity, onTimePct, run, STORYLINE } from "market-sim";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import { market, ME } from "./test.setup";
import type { Market } from "./test.setup";

let m: Market;
beforeEach(() => { vi.useFakeTimers(); m = market(); });
afterEach(() => void vi.useRealTimers());

describe("the evening", () => {
  test("saved and loaded a hundred times, it ends exactly as it does in the simulator", async () => {
    const city = await m.start();
    const seed = (await m.t.run((ctx) => ctx.db.get("cities", city)))!.seed;
    // Real time runs at 30 market minutes a minute, so the rest of the evening takes about six and a half.
    await m.watch(city, 7 * 60_000);
    const here = await m.view(city);
    const { state, stats } = run(newCity(seed), { until: EVENING_ENDS, seed, storyline: STORYLINE });
    expect(here.minute).toBe(EVENING_ENDS);
    expect(here.stats).toEqual(stats);
    expect(here.cash).toBeCloseTo(state.city.cash, 6);
    expect(here.awake).toBe(false);
    expect(new Set(here.curve.map(({ minute }) => minute)).size).toBe(here.curve.length);
    expect(onTimePct(here.stats)).toBeLessThan(100);
  });

  test("goes on only while somebody watches, and waits for them to come back", async () => {
    const city = await m.start();
    await m.watch(city, 20_000);
    await m.pass(60_000);
    const left = await m.view(city);
    expect(left.awake).toBe(false);
    await m.pass(60 * 60_000, 60_000);
    expect((await m.view(city)).minute).toBe(left.minute);
    await m.watch(city, 20_000);
    const back = await m.view(city);
    expect(back.awake).toBe(true);
    expect(back.minute - left.minute).toBeGreaterThan(5);
    expect(back.minute - left.minute).toBeLessThan(20);
  });

  test("a storm brought early does not make time run twice as fast", async () => {
    const city = await m.start();
    await m.watch(city, 20_000);
    await m.t.mutation(api.storms.breakBridge, { city, visitor: ME });
    await m.pass(1_000);
    const before = await m.view(city);
    expect(before.links.find(({ key }) => key === before.storm!.broke)!.open).toBe(false);
    await m.watch(city, 60_000);
    // The storm is worked out at once, up to one step of three minutes early. A second chain of steps would give 60.
    expect(Math.abs((await m.view(city)).minute - before.minute - 30)).toBeLessThanOrEqual(3);
  });
});
