import { EVENING_ENDS, run } from "market-sim";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { load } from "./city";
import { AGENTS, DREAMS_PER_AGENT } from "./limits";
import { market, ME, refusal, STRANGER } from "./test.setup";
import type { Market } from "./test.setup";

let m: Market, city: Id<"cities">;
beforeEach(async () => {
  vi.useFakeTimers();
  vi.spyOn(Math, "random").mockReturnValue(0.4242); // the same evening every time
  m = market();
  city = await m.start();
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

/** 8:00 pm with the bridge down. */
async function storm() {
  await m.watch(city, 1_000);
  await m.skipTo(city, 120);
  await m.t.mutation(api.storms.breakBridge, { city, visitor: ME });
  await m.pass(2_000);
}
const winner = (asked: Awaited<ReturnType<Market["ask"]>>) => asked.agents.find(({ rank }) => rank === 1)!;
const keep = (world: string, settle?: Record<string, "reality" | "world">) => m.t.mutation(api.ask.keep, { world, visitor: ME, settle });
const live = () => m.t.run(async (ctx) => (await load(ctx, (await ctx.db.get("cities", city))!)).state);

describe("asking", () => {
  test("eight agents come back with ranked plans, and the real city never notices", async () => {
    await storm();
    const before = await live();
    const asked = await m.ask(city, "How do we keep Kilnhill fed without hiring anyone?");
    expect(asked).toMatchObject({ state: "ready", mode: "scripted" });
    expect(asked.agents.map(({ state }) => state)).toEqual(Array(AGENTS).fill("done"));
    expect(asked.agents.map(({ rank }) => rank).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(asked.dreams).toBeLessThanOrEqual(AGENTS * DREAMS_PER_AGENT);
    expect(winner(asked).best!.onTimePct).toBeGreaterThan(100 * asked.baseline!.onTime / (asked.baseline!.onTime + asked.baseline!.late + asked.baseline!.lost));
    // Nobody hired anything, not in what they say and not in what their worlds hold.
    for (const { world, plan } of asked.agents) {
      expect(plan.join()).not.toMatch(/hire|call in/i);
      expect((await m.t.query(api.ask.review, { world })).sentences.map(({ kind }) => kind)).not.toContain("hire");
    }
    const after = await live();
    expect(after.rules).toEqual(before.rules);
    expect(after.stalls).toEqual(before.stalls);
    expect(after.links.map(({ hiredUntil }) => hiredUntil)).toEqual(before.links.map(({ hiredUntil }) => hiredUntil));
    expect((await m.view(city)).messages).toEqual([]);
  });

  test("a recorded evening reads back as it was lived", async () => {
    await storm();
    const asked = await m.ask(city, "How do we keep Kilnhill fed?");
    const { trace, stats } = await m.t.query(api.ask.trace, { trace: winner(asked).trace! });
    const riders = (await m.view(city, winner(asked).world)).riders.length;
    expect(trace.legs.length).toBeGreaterThan(100);
    for (const [rider, ...corners] of trace.legs) {
      expect(rider).toBeLessThan(riders);
      const minutes = corners.filter((_, i) => i % 2);
      expect(minutes).toEqual(minutes.toSorted((a, b) => a - b));
      expect(minutes.at(-1)!).toBeLessThan(EVENING_ENDS + 60);
    }
    // Every dinner on the recording is a dinner in the numbers.
    const atStart = asked.nothing[0]!;
    const count = (kind: string) => trace.marks.filter(([, one]) => one === kind).length;
    expect(count("lost")).toBe(stats.lost - atStart.lost);
    expect(count("done") + count("late")).toBe(stats.done - atStart.done);
  });
});

describe("keeping a plan", () => {
  test("makes it real once, sends what it held once, and throws the others away", async () => {
    await storm();
    const asked = await m.ask(city, "Be honest with people on Kilnhill, keep them happy");
    // A plan that texts people is the one with something to hold back.
    const plans = await Promise.all(asked.agents.map(async (agent) => ({ ...agent, held: (await m.t.query(api.ask.review, { world: agent.world })).held })));
    const plan = plans.find(({ held }) => held.some(({ kind }) => kind === "text"))!;
    expect((await m.view(city)).messages).toEqual([]);
    const kept = await keep(plan.world);
    expect(kept.ok).toBe(true);
    await m.pass(1_000);
    const sent = (await m.t.run((ctx) => ctx.db.query("messages").collect()));
    const told = plan.held.reduce((sum, { count }) => sum + count, 0);
    expect(sent.length).toBeGreaterThan(0);
    expect(sent.length).toBeLessThanOrEqual(told);
    expect(new Set(sent.map(({ to, home, text }) => `${to} ${home} ${text}`)).size).toBe(sent.length);
    for (const { home } of sent) expect(home).toMatch(/\S/);

    for (const { world } of asked.agents) expect(await refusal(keep(world))).toBe("That plan can no longer be kept.");
    await m.pass(5_000);
    expect(await m.t.run((ctx) => ctx.db.query("messages").collect())).toHaveLength(sent.length);
    const track = (await m.t.query(api.ask.track, { ask: asked.id }))!;
    expect(track.predicted.at(-1)!.minute).toBe(EVENING_ENDS);
  });

  test("stops when the city changed the same thing, and changes nothing until that is settled", async () => {
    await storm();
    const asked = await m.ask(city, "How do we keep Kilnhill fed?");
    const { world } = asked.agents[0]!;
    await m.t.mutation(api.levers.setFee, { city, visitor: ME, isle: "saltgate", coins: 9 });
    await m.t.mutation(api.levers.setFee, { city, visitor: ME, isle: "saltgate", coins: 7, world });
    const before = await live();
    const refused = await keep(world);
    expect(refused).toMatchObject({ ok: false, clashes: [{ reality: "9 coins", world: "7 coins" }] });
    expect((await live()).rules).toEqual(before.rules);
    const { clashes } = refused as Extract<typeof refused, { ok: false }>;
    expect(await keep(world, { [clashes[0]!.key]: "reality" })).toMatchObject({ ok: true });
    expect((await live()).rules.fee.saltgate).toBe(9);
  });

  test("leaves a city that still adds up when the owner did the same things meanwhile", async () => {
    await storm();
    await m.skipTo(city, 183); // by 9:03 pm the kitchens are behind
    const asked = await m.ask(city, "How do we keep Kilnhill fed?");
    const { world } = asked.agents[0]!;
    const { callInRiders, cancelOrders, openPopup } = api.levers;
    const plan = { city, visitor: ME, world }, owner = { city, visitor: ME };
    for (const isle of ["kilnhill", "saltgate", "reedside", "lantern"] as const)
      await m.t.mutation(cancelOrders, { ...plan, isle, late: -15 }).catch(() => null); // not everywhere somebody waits
    for (const who of [plan, owner]) {
      await m.t.mutation(callInRiders, { ...who, count: 2, until: 240 });
      await m.t.mutation(openPopup, { ...who, isle: "moonpier" });
    }
    // The plan cancels dinners that were still in a kitchen. Some of them leave before it is kept.
    await m.watch(city, 7_000);
    const { clashes } = await m.t.query(api.ask.review, { world });
    const left = clashes.filter(({ sentence }) => sentence.startsWith("The plan cancels"));
    expect(left.length).toBeGreaterThan(0);
    expect(await keep(world, Object.fromEntries(clashes.map(({ key }) => [key, "reality" as const])))).toMatchObject({ ok: true });

    const state = await live();
    for (const rows of [state.riders, state.stalls, state.orders]) expect(new Set(rows.map(({ key }) => key)).size).toBe(rows.length);
    const riders = new Map(state.riders.map((rider) => [rider.key, rider]));
    for (const order of state.orders.filter((one) => one.state === "onway")) expect(riders.get(order.rider!)?.carrying).toContain(order.key);
    // From here on every order that is open ends exactly once.
    const { trace, stats } = run(state, { until: EVENING_ENDS, seed: 1, trace: true });
    const now = state.city.tally;
    const count = (...kinds: string[]) => trace!.marks.filter(([, kind]) => kinds.includes(kind)).length;
    expect(stats.onTime + stats.late).toBe(now.onTime + now.late + count("done", "late"));
    expect(stats.lost).toBe(now.lost + count("lost"));
    expect(state.orders.filter(({ doneAt }) => doneAt === null).length + count("placed")).toBe(count("done", "late", "lost") + stats.waiting);
  });
});

describe("somebody else's city", () => {
  test("cannot be changed, with or without a world", async () => {
    await storm();
    const mine = (await m.ask(city, "How do we keep Kilnhill fed?")).agents[0]!.world;
    const theirs = await m.start(STRANGER);
    const fee = { isle: "saltgate" as const, coins: 9 };
    const { t } = m;
    const ask = (await t.query(api.ask.latest, { city }))!;
    const owner = "Only the person who started this city can do that.", elsewhere = "That world belongs to another city.";
    expect(await refusal(t.mutation(api.levers.setFee, { city, visitor: STRANGER, ...fee }))).toBe(owner);
    expect(await refusal(t.mutation(api.levers.setFee, { city, visitor: STRANGER, ...fee, world: mine }))).toBe(owner);
    // Their own city as the ticket into my world.
    expect(await refusal(t.mutation(api.levers.setFee, { city: theirs, visitor: STRANGER, ...fee, world: mine }))).toBe(elsewhere);
    expect(await refusal(t.query(api.cities.view, { city: theirs, world: mine }))).toBe(elsewhere);
    expect(await refusal(t.mutation(api.storms.breakBridge, { city, visitor: STRANGER }))).toBe(owner);
    expect(await refusal(t.mutation(api.ask.start, { city, visitor: STRANGER, question: "Close it all" }))).toBe(owner);
    expect(await refusal(t.mutation(api.ask.keep, { world: mine, visitor: STRANGER }))).toBe(owner);
    expect(await refusal(t.mutation(api.ask.stop, { ask, visitor: STRANGER }))).toBe(owner);
    expect((await live()).rules.fee.saltgate).not.toBe(9);
    expect((await t.query(api.ask.view, { ask })).state).toBe("ready");
  });

  test("never shows whose it is", async () => {
    await storm();
    const asked = await m.ask(city, "How do we keep Kilnhill fed?");
    const { world, trace } = winner(asked);
    const { t } = m;
    const everything = [
      await t.query(api.cities.view, { city }), await t.query(api.cities.view, { city, visitor: ME }), await t.query(api.cities.view, { city, world }),
      await t.query(api.cities.mine, { city, visitor: STRANGER }), await t.query(api.ask.latest, { city }), asked,
      await t.query(api.ask.trace, { trace: trace! }), await t.query(api.ask.review, { world }), await t.query(api.ask.track, { ask: asked.id }),
    ];
    expect(JSON.stringify(everything)).not.toContain(ME);
    expect((everything[0] as { owner: boolean }).owner).toBe(false);
    expect((everything[1] as { owner: boolean }).owner).toBe(true);
  });
});

test("one visitor cannot ask all day", async () => {
  await storm();
  const ask = () => m.t.mutation(api.ask.start, { city, visitor: ME, question: "What now?" });
  for (let i = 0; i < 6; i++) await ask();
  expect(await refusal(ask())).toMatch(/all the questions for this hour/);
  // A new question replaces the old one, so there is never more than one set of worlds to pay for.
  const open = await m.t.run(async (ctx) => (await ctx.db.query("asks").collect()).filter(({ state }) => state === "thinking"));
  expect(open).toHaveLength(1);
});
