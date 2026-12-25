import { expect, test } from "vitest";
import { api } from "../example/convex/_generated/api.js";
import type { Doc } from "../example/convex/_generated/dataModel.js";
import { start } from "./setup.js";

type Menu = Partial<Pick<Doc<"menus">, "hours" | "prices" | "offer">>;

/** A menu that a world and reality each change in their own way. */
async function menuWith(was: Menu, ours: Menu, theirs: Menu) {
  const t = start();
  const menu = await t.mutation(api.menus.add, { zone: 1, text: "Tea and soup" });
  await t.mutation(api.menus.change, { menu, ...was });
  const world = await t.mutation(api.worlds.open, { name: "plan" });
  await t.mutation(api.menus.change, { menu, ...ours, world });
  await t.mutation(api.menus.change, { menu, ...theirs });
  return {
    t,
    menu,
    world,
    now: async (world?: string) => (await t.query(api.menus.ofZone, { zone: 1, world }))[0]!,
  };
}

test("two sides can change two parts of one object, also after a refresh", async () => {
  const { t, world, now } = await menuWith(
    { prices: { tea: 2, soup: 5 } },
    { prices: { tea: 3, soup: 5, rice: 4 }, hours: { from: 8, to: 17 } },
    { prices: { tea: 2, noodles: 7 }, hours: { from: 9, to: 18 } },
  );
  const both = { prices: { tea: 3, rice: 4, noodles: 7 }, hours: { from: 8, to: 18 } };
  expect(await t.mutation(api.worlds.refresh, { id: world })).toEqual({ clashes: [] });
  expect(await now(world)).toMatchObject(both);
  expect(await t.mutation(api.worlds.merge, { id: world })).toMatchObject({ ok: true, changed: 1 });
  expect((await now()).prices).toEqual(both.prices);
  expect((await now()).hours).toEqual(both.hours);
});

test("the same part of an object is a clash, and its answer leaves the other parts alone", async () => {
  const { t, menu, world, now } = await menuWith(
    { prices: { tea: 2, soup: 5 } },
    { prices: { tea: 3, soup: 5 } },
    { prices: { tea: 4, soup: 6 } },
  );
  const clash = { key: `menus/${menu}/prices.tea`, field: "prices.tea", base: 2, reality: 4, world: 3 };
  expect(await t.mutation(api.worlds.refresh, { id: world })).toMatchObject({ clashes: [clash] });
  expect(await t.mutation(api.worlds.merge, { id: world })).toMatchObject({ ok: false, clashes: [clash] });
  await t.mutation(api.worlds.merge, { id: world, settle: { [clash.key]: "world" } });
  expect((await now()).prices).toEqual({ tea: 3, soup: 6 });
});

test("a field that can have two shapes is never put together from both", async () => {
  const { t, menu, world } = await menuWith(
    { offer: { kind: "gift", dish: "Tea" } },
    { offer: { kind: "less", percent: 10 } },
    { offer: { kind: "gift", dish: "Tea", above: 20 } },
  );
  expect(await t.mutation(api.worlds.merge, { id: world })).toMatchObject({
    ok: false,
    clashes: [{ key: `menus/${menu}/offer`, why: "both-changed" }],
  });
});

test("an id inside a text points at the merged row too", async () => {
  const t = start();
  const world = await t.mutation(api.worlds.open, { name: "plan" });
  const { order } = await t.mutation(api.shop.hire, { name: "Ana", zone: 1, dish: "Noodles", world });
  await t.mutation(api.menus.add, { zone: 1, text: `Like orders/${order}, with rice`, world });
  await t.mutation(api.worlds.merge, { id: world });
  const [[real], [menu]] = [await t.query(api.shop.orders, {}), await t.query(api.menus.ofZone, { zone: 1 })];
  expect(real!._id).not.toBe(order);
  expect(menu!.text).toBe(`Like orders/${real!._id}, with rice`);
});

test("ids next to letters or other ids in a text follow the merged rows", async () => {
  const t = start();
  const world = await t.mutation(api.worlds.open, { name: "plan" });
  const { order, courier } = await t.mutation(api.shop.hire, { name: "Ana", zone: 1, dish: "Tea", world });
  await t.mutation(api.menus.add, { zone: 1, text: `pair${order}${courier}1`, world });
  const result = await t.mutation(api.worlds.merge, { id: world });
  if (!result.ok) throw new Error("Expected a clean merge");
  const [menu] = await t.query(api.menus.ofZone, { zone: 1 });
  expect(menu!.text).toBe(`pair${result.ids[order]}${result.ids[courier]}1`);
});
