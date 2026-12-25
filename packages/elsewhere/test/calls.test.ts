import { beforeEach, expect, test } from "vitest";
import { api } from "../example/convex/_generated/api.js";
import { start } from "./setup.js";

let t: ReturnType<typeof start>;
beforeEach(() => void (t = start()));

const open = (from?: string) => t.mutation(api.worlds.open, { name: "plan", from });
const merge = (id: string) => t.mutation(api.worlds.merge, { id });
const all = async () =>
  (await t.query(api.tallies.all, { of: null })).map(({ name, count }) => [name, count]);

test("another component answers a world as if it had acted, and acts when the world merges", async () => {
  const world = await open();
  const { order, tally } = await t.mutation(api.tallies.order, { name: "", world });
  // Each call finds what the ones before it did, also in a world opened from here.
  expect(await t.action(api.tallies.addTwice, { tally, world })).toEqual([2, 3]);
  const inner = await open(world);
  expect(await t.mutation(api.tallies.add, { tally, world: inner })).toBe(4);
  expect(await all()).toEqual([]);
  expect((await t.query(api.worlds.review, { world })).effects).toHaveLength(4);

  expect(await merge(inner)).toMatchObject({ ok: true });
  expect(await all()).toEqual([]);
  const merged = await merge(world);
  if (!merged.ok) throw new Error("It does not merge.");
  const [real] = await t.query(api.tallies.all, { of: null });
  expect(real).toMatchObject({ name: merged.ids[order], count: 4 });
  // The order speaks of the tally by the id it really has.
  expect(await t.query(api.shop.orders, {})).toMatchObject([{ _id: merged.ids[order], dish: real!.id }]);
});

test("a merge asks before it acts on an answer that would be another one now", async () => {
  const { tally } = await t.mutation(api.tallies.order, { name: "Tea" });
  const world = await open();
  expect(await t.mutation(api.tallies.add, { tally, world })).toBe(2);
  await t.mutation(api.tallies.add, { tally });

  const answer = (count: number) => ({ tally, count });
  const asked = await merge(world);
  expect(asked).toMatchObject({
    ok: false,
    clashes: [{ why: "answered-differently", world: answer(2), reality: answer(3) }],
  });
  expect(await all()).toEqual([["Tea", 2]]);
  const settle = Object.fromEntries(asked.ok ? [] : asked.clashes.map(({ key }) => [key, "world" as const]));
  expect(await t.mutation(api.worlds.merge, { id: world, settle })).toMatchObject({ ok: true, sent: 1 });
  expect(await all()).toEqual([["Tea", 3]]);
});
