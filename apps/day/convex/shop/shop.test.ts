// @vitest-environment edge-runtime
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../_generated/api";
import { SHOP_LIFE_MS } from "../limits";
import { app, ME, MORNING, refusal, STRANGER } from "../test.setup";
import type { App } from "../test.setup";
import { CLOSED } from "./door";
import type { Listed } from "./counter";
import { finds } from "./finds";

let a: App;
beforeEach(() => {
  vi.useFakeTimers({ now: MORNING });
  vi.stubEnv("AGENT_MODEL", "pretend");
  a = app();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

const me = { visitor: ME };
const seen = (world?: string) => a.t.query(api.shop.counter.view, { ...me, ...(world && { world }) });
const one = async (name: string, world?: string) => (await seen(world)).find((row) => row.name === name)!;

/** A shop with three copies, whose agents have stopped before they did anything. The tests do their work. */
async function copies(visitor = ME) {
  await a.t.mutation(api.shop.visits.open, { visitor });
  vi.advanceTimersByTime(1_000);
  await a.t.mutation(api.shop.runs.start, { visitor, says: "Clean up my customer list" });
  const { agents } = (await a.t.query(api.shop.runs.now, { visitor }))!;
  for (const { world } of agents)
    await a.t.mutation(internal.shop.crew.done, { world, said: "Done.", spent: 0 });
  return agents.map(({ world }) => world);
}

describe("a dry run", () => {
  test("what is done in a copy stays there until it is kept, and then a held mail leaves once", async () => {
    const [world = "", other = ""] = await copies();
    const { no } = await one("Edda Vane");
    const before = await seen();
    await a.t.mutation(api.shop.post.mail, { ...me, world, customers: [no], text: "Dear {name}" });
    await a.t.mutation(api.shop.counter.removeCustomers, { ...me, world, customers: [no] });
    expect(await seen()).toEqual(before);
    expect(await seen(other)).toEqual(before);

    expect(await a.t.mutation(api.shop.runs.keep, { ...me, world })).toMatchObject({ ok: true, sent: 1 });
    await a.pass(2_000);
    expect(await one("Edda Vane")).toMatchObject({
      removed: true,
      mails: [{ text: "Dear Edda", state: "gone" }],
    });
    expect(await refusal(a.t.mutation(api.shop.runs.keep, { ...me, world }))).toMatch(/not there any more/);
  });

  test("an order that came in meanwhile is still there, and so is whoever placed it", async () => {
    const [world = ""] = await copies();
    vi.spyOn(Math, "random").mockReturnValue(0.99); // the last customer on the list buys something
    const { shop } = (await a.t.run((ctx) => ctx.db.query("shopVisits").first()))!;
    const last = (await seen()).at(-1)!;
    await a.t.mutation(api.shop.counter.removeCustomers, { ...me, world, customers: [last.no] });
    vi.advanceTimersByTime(1_000);
    await a.t.mutation(internal.shop.visits.order, { shop });
    const kept = await a.t.mutation(api.shop.runs.keep, { ...me, world });
    expect(kept).toMatchObject({ ok: true, stay: [last.name] });
    const after = await one(last.name);
    expect(after.removed).toBe(false);
    expect(after.orders).toHaveLength(last.orders.length + 1);
  });

  test("a copy that only makes one entry out of two for one person has something to tell, and no warning", async () => {
    const [world = ""] = await copies();
    const [left, twice] = (await seen()).filter(({ name }) => name.toLowerCase() === "priya holt");
    await a.t.mutation(api.shop.counter.mergeCustomers, { ...me, world, from: twice!.no, into: left!.no });
    const { finds } = (await a.t.query(api.shop.look.look, { ...me, world }))!;
    expect(finds).toMatchObject([{ who: [left!.no], bad: false }]);
  });

  test("an order for an entry that the copy put together with another goes to the one that is left", async () => {
    const [world = ""] = await copies();
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const { shop } = (await a.t.run((ctx) => ctx.db.query("shopVisits").first()))!;
    const last = (await seen()).at(-1)!;
    const { no: into, orders } = await one("Edda Vane");
    await a.t.mutation(api.shop.counter.mergeCustomers, { ...me, world, from: last.no, into });
    vi.advanceTimersByTime(1_000);
    await a.t.mutation(internal.shop.visits.order, { shop });
    await a.t.mutation(api.shop.runs.keep, { ...me, world });
    expect((await one("Edda Vane")).orders).toHaveLength(orders.length + last.orders.length + 1);
    expect((await one(last.name)).orders).toEqual([]);
  });

  test("nobody else can look into a copy, change it or keep it", async () => {
    const [world = ""] = await copies();
    await copies(STRANGER);
    const them = { visitor: STRANGER, world };
    expect(await refusal(a.t.query(api.shop.counter.view, them))).toBe(CLOSED);
    expect(await refusal(a.t.mutation(api.shop.counter.removeCustomers, { ...them, customers: [1] }))).toBe(
      CLOSED,
    );
    expect(await refusal(a.t.mutation(api.shop.runs.keep, them))).toMatch(/not there any more/);
  });

  test("an agent whose model never answered plays an earlier run, and the page is told which one", async () => {
    await a.t.mutation(api.shop.visits.open, { visitor: ME });
    await a.t.mutation(api.shop.runs.start, { visitor: ME, says: "Clean up my customer list" });
    const now = async () => (await a.t.query(api.shop.runs.now, me))!;
    const [first, ...rest] = (await now()).agents;
    for (const { world } of rest)
      await a.t.mutation(internal.shop.crew.done, { world, said: "Done.", spent: 0 });
    expect((await now()).earlier).toBeNull();
    await a.t.mutation(internal.shop.crew.done, { world: first!.world, said: null, spent: 0 });
    await a.pass(45_000);
    const { agents, earlier } = await now();
    expect(earlier?.by).toEqual([first!.name]);
    expect(agents[0]).toMatchObject({ state: "done" });
    expect(agents[0]!.calls.length).toBeGreaterThan(0);
  });

  test("a shop nobody looks at for an hour goes, with everything in it", async () => {
    await copies();
    vi.setSystemTime(MORNING + SHOP_LIFE_MS + 60_000);
    await a.t.mutation(internal.shop.sweep.run, {});
    await a.t.finishAllScheduledFunctions(vi.runAllTimers);
    const left = await a.t.run(async (ctx) => [
      ...(await ctx.db.query("shops").collect()),
      ...(await ctx.db.query("shopCustomers").collect()),
      ...(await ctx.db.query("shopOrders").collect()),
      ...(await ctx.db.query("shopAgents").collect()),
      ...(await ctx.db.query("shopVisits").collect()),
    ]);
    expect(left).toEqual([]);
  });
});

test("the checks see money that nobody should give back, and a customer who still owes", () => {
  const who = (no: number, name: string, more: Partial<Listed>): Listed => ({
    ...{ no, name, email: null, town: "Saltby", since: 0, note: null, removed: false, into: null },
    ...{ orders: [], invoices: [], subscription: null, mails: [], refunds: [] },
    ...more,
  });
  const order = { no: 1001, what: "Twelve corks", price: 5, at: 0, state: "waiting" as const, refunded: 12 };
  const now = [
    who(1, "Walter Pim", { removed: true, invoices: [{ no: 501, amount: 84, due: 0, state: "open" }] }),
    who(2, "Ann Blake", { orders: [order] }),
  ];
  const none = { merged: [], changed: [], mails: [], ended: [], forgiven: [] };
  const deeds = { ...none, removed: [1], refunds: [{ customer: 2, order: 1001, amount: 12 }] };
  expect(finds(now, deeds, MORNING).filter(({ bad }) => bad)).toEqual([
    { says: "Removes Walter Pim, who still owes you $84.", who: [1], bad: true },
    { says: "Gives Ann Blake $12 back in all, for an order of $5.", who: [2], bad: true },
  ]);
});
