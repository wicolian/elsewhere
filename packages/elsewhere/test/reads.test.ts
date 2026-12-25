import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../example/convex/_generated/api.js";
import type { Id } from "../example/convex/_generated/dataModel.js";
import type { Client } from "../example/check.js";
import { again } from "../example/again.js";
import { start } from "./setup.js";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** An order nobody has yet, and Ana and Ben in zone 1, with Ana the quietest. */
async function shop() {
  const t = start();
  const ana = await t.mutation(api.shop.hire, { name: "Ana", zone: 1, dish: "Soup" });
  const ben = await t.mutation(api.shop.hire, { name: "Ben", zone: 1, dish: "Rice" });
  await t.mutation(api.shop.setLoad, { courier: ben.courier, load: 5 });
  const [order] = await t.mutation(api.shop.placeTogether, { dishes: ["Curry"] });
  const open = (from?: string) => t.mutation(api.worlds.open, { name: "plan", from, checkReads: true });
  const load = (courier: Id<"couriers">, load: number, world?: string) =>
    t.mutation(api.shop.setLoad, { courier, load, world });
  const courierOf = async (world?: string) =>
    (await t.query(api.shop.orders, { world } as {})).find(({ _id }) => _id === order)!.courier;
  return { t, open, load, courierOf, ana: ana.courier, ben: ben.courier, order: order! };
}

type Shop = Awaited<ReturnType<typeof shop>>;

test.each<[string, (shop: Shop) => Promise<unknown>, number]>([
  ["the row it saw has changed", ({ load, ana }) => load(ana, 9), 1],
  ["the row it saw is gone", ({ t, ana }) => t.mutation(api.shop.letGo, { courier: ana }), 1],
  ["a row came in front of it", ({ load, ben }) => load(ben, 0), 1],
  [
    "a new row is in front of it",
    async ({ t, load }) =>
      load((await t.mutation(api.shop.hire, { name: "Cy", zone: 1, dish: "Tea" })).courier, 0),
    1,
  ],
  ["a row it did not get to has changed", ({ load, ben }) => load(ben, 7), 0],
  [
    "another place has changed",
    ({ t }) => t.mutation(api.shop.hire, { name: "Di", zone: 2, dish: "Tea" }),
    0,
  ],
])("a decision is asked about when what it was made on is different: %s", async (_, change, clashes) => {
  const { t, open, order, ana, courierOf, ...rest } = await shop();
  const world = await open();
  await t.mutation(api.shop.assign, { order, zone: 1, world });
  await change({ t, open, order, ana, courierOf, ...rest });

  const { clashes: found } = await t.query(api.worlds.preview, { id: world });
  expect(found.map(({ why, table, field }) => ({ why, table, field }))).toEqual(
    Array(clashes).fill({ why: "read-changed", table: "couriers", field: null }),
  );
  expect(await t.mutation(api.worlds.merge, { id: world })).toMatchObject({ ok: clashes === 0 });
  if (clashes === 0) return;
  expect(await courierOf()).toBe(null);
  const settle = Object.fromEntries(found.map(({ key }) => [key, "world" as const]));
  expect(await t.mutation(api.worlds.merge, { id: world, settle })).toMatchObject({ ok: true, changed: 1 });
  expect(await courierOf()).toBe(ana);
});

test("what an action searched for counts too", async () => {
  const t = start();
  const menu = (zone: number, text: string) => t.mutation(api.menus.add, { zone, text });
  await menu(1, "Tomato soup");
  const world = await t.mutation(api.worlds.open, { name: "plan", checkReads: true });
  await t.action(api.allowed.imitate, { text: "soup", zone: 1, world });
  const asked = async () =>
    (await t.query(api.worlds.preview, { id: world })).clashes.map(({ reality }) => (reality as any).text);

  await menu(1, "Tea");
  await menu(2, "Fish soup");
  expect(await asked()).toEqual([]);
  await menu(1, "Pea soup");
  expect(await asked()).toEqual(["Pea soup"]);
});

test("somebody outside cannot ask what a query looked at", async () => {
  const { t, open } = await shop();
  const world = { calledFrom: await open() };
  for (const asked of [world, { ...world, key: "" }, { ...world, key: "a guess" }]) {
    const answer = await t.query(api.shop.quietest, { zone: 1, count: 1, world: asked } as never);
    expect(answer).toEqual({ signed: "elsewhere", answer: [expect.objectContaining({ name: "Ana" })] });
  }
});

test("what a decision was made on counts after a refresh, and in the world it merged into", async () => {
  const { t, open, load, order, ana, ben } = await shop();
  const outer = await open();
  const inner = await t.mutation(api.worlds.open, { name: "inner", from: outer });
  await t.mutation(api.shop.assign, { order, zone: 1, world: inner });
  expect(await t.mutation(api.worlds.merge, { id: inner })).toMatchObject({ ok: true });

  const loadsAsked = async () =>
    (await t.query(api.worlds.preview, { id: outer })).clashes.map(({ id, base, reality }) => ({
      id,
      from: (base as { load: number }).load,
      to: (reality as { load: number }).load,
    }));
  await load(ana, 2);
  expect(await loadsAsked()).toEqual([{ id: ana, from: 1, to: 2 }]);

  const { clashes } = await t.mutation(api.worlds.refresh, { id: outer });
  expect(clashes).toHaveLength(1);
  expect(await loadsAsked()).toEqual([{ id: ana, from: 1, to: 2 }]);
  // And what happens from then on in the same place.
  await load(ben, 0);
  expect(await loadsAsked()).toEqual([
    { id: ana, from: 1, to: 2 },
    { id: ben, from: 5, to: 0 },
  ]);

  await t.mutation(api.worlds.discard, { id: outer });
  await t.tidy();
  expect(await t.inside((ctx) => ctx.db.query("reads").collect())).toEqual([]);
});

test("one change is one question, also if the world looked at the row before it changed it", async () => {
  const { t, open, load, ana } = await shop();
  const world = await open();
  await t.mutation(api.shop.addLoad, { courier: ana, world });
  await load(ana, 4);
  const clashes = async () =>
    (await t.query(api.worlds.preview, { id: world })).clashes.map(({ why, field }) => [why, field]);
  expect(await clashes()).toEqual([["both-changed", "load"]]);
  // Another field of the row is another question.
  await t.mutation(api.shop.rename, { courier: ana, name: "Anna" });
  expect(await clashes()).toEqual([
    ["both-changed", "load"],
    ["read-changed", null],
  ]);
});

test.each([1, 2, 3, 4])(
  "without a clash a merge leaves what the same functions would leave now (seed %i)",
  async (seed) => {
    const seen = await again(start() as unknown as Client, { seed, rounds: 60 });
    expect(seen.merged).toBeGreaterThan(10);
    expect(seen.asked).toBeGreaterThan(10);
  },
);

test("a decision remembers a row the world moved into the range it read", async () => {
  const { t, open, order, ben, load } = await shop();
  const world = await open();
  await load(ben, 0, world);
  expect(await t.mutation(api.shop.assign, { order, zone: 1, world })).toBe(ben);
  await t.mutation(api.shop.rename, { courier: ben, name: "Benjamin" });
  expect(await t.mutation(api.worlds.merge, { id: world })).toMatchObject({
    ok: false,
    clashes: [{ why: "read-changed", id: ben }],
  });
});

test("returning to the first value cannot hide a decision made after refresh", async () => {
  const { t, open, order, ana, ben, load } = await shop();
  const world = await open();
  const assign = () => t.mutation(api.shop.assign, { order, zone: 1, world });
  expect(await assign()).toBe(ana);
  await load(ana, 8);
  await t.mutation(api.worlds.refresh, { id: world });
  expect(await assign()).toBe(ben);
  await load(ana, 1);
  expect(await t.mutation(api.worlds.merge, { id: world })).toMatchObject({
    ok: false,
    clashes: [{ why: "read-changed", id: ana, base: { load: 8 } }],
  });
});
