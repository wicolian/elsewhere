import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../example/convex/_generated/api.js";
import type { Id } from "../example/convex/_generated/dataModel.js";
import { start } from "./setup.js";

let t: ReturnType<typeof start>;
beforeEach(() => void (t = start()));

const add = (text: string, { zone = 1, taste = [1, 0] } = {}, world?: string) =>
  t.mutation(api.menus.add, { zone, text, taste, world });
const change = (menu: Id<"menus">, to: { text?: string; zone?: number; taste?: number[] }, world?: string) =>
  t.mutation(api.menus.change, { menu, ...to, world });
const open = () => t.mutation(api.worlds.open, { name: "plan" });

describe("text search in a world", () => {
  const search = async (text: string, zone?: number, world?: string) =>
    (await t.query(api.allowed.search, { text, zone, world })).page.map(({ text }) => text);

  test("finds the rows as they are there", async () => {
    const gone = await add("Tomato soup");
    const later = await add("Soup with bread");
    const moved = await add("Soup with rice");
    const tea = await add("Tea");
    const world = await open();
    await t.mutation(api.menus.remove, { menu: gone, world });
    await change(moved, { zone: 2 }, world);
    await change(tea, { text: "Cold soup" }, world);
    await add("Soup of the day", {}, world);
    // Reality goes on, and the world does not see it.
    await change(later, { text: "Bread" });
    await add("Another soup");

    const here = ["Cold soup", "Soup of the day", "Soup with bread"];
    expect((await search("soup", 1, world)).sort()).toEqual(here);
    expect((await search("day sou", 1, world)).sort()).toEqual(here);
    expect(await search("soup", 2, world)).toEqual(["Soup with rice"]);
    expect(await search("tea", undefined, world)).toEqual([]);
    expect((await search("soup", 1)).sort()).toEqual(["Another soup", "Soup with rice", "Tomato soup"]);
  });

  test("puts a row of the world between the real ones by how well it fits, and pages follow that", async () => {
    await add("Tomato soup and bread");
    await add("Soup for everybody who comes in late");
    const world = await open();
    await add("Soup, tomato or not, for everybody who comes in late", {}, world);
    await add("Soup", {}, world);
    const best = [
      "Tomato soup and bread",
      "Soup, tomato or not, for everybody who comes in late",
      "Soup",
      "Soup for everybody who comes in late",
    ];
    expect(await search("tomato soup", undefined, world)).toEqual(best);

    const page = (cursor: string | null) =>
      t.query(api.allowed.search, { text: "tomato soup", page: { numItems: 1, cursor }, world });
    const pages: string[] = [];
    let found = await page(null);
    for (; !found.isDone; found = await page(found.continueCursor)) pages.push(found.page[0]!.text);
    expect(pages).toEqual(best);
  });
});

test("a vector search in a world finds the nearest rows as they are there", async () => {
  const near = async (zones: number[], limit: number, world?: string) => {
    const found = await t.action(api.menus.near, { taste: [1, 0], zones, limit, world });
    const menus = (
      await Promise.all([1, 2].map((zone) => t.query(api.menus.ofZone, { zone, world })))
    ).flat();
    return found.map(({ _id, _score }) => [menus.find((one) => one._id === _id)?.text, _score.toFixed(2)]);
  };
  const gone = await add("Gone", { taste: [1, 0] });
  const turned = await add("Turned", { taste: [1, 0] });
  const later = await add("Later", { taste: [3, 4] });
  await add("Same", { taste: [0, 1] });
  const world = await open();
  await t.mutation(api.menus.remove, { menu: gone, world });
  await change(turned, { taste: [-2, 0] }, world);
  await add("New", { taste: [8, 6] }, world);
  await add("Elsewhere", { zone: 2, taste: [5, 0] }, world);
  await change(later, { taste: [1, 0] });

  const here = [
    ["New", "0.80"],
    ["Later", "0.60"],
    ["Same", "0.00"],
    ["Turned", "-1.00"],
  ];
  expect(await near([1], 10, world)).toEqual(here);
  // The two nearest real rows are different here, and must not cost the world a place.
  expect(await near([1], 3, world)).toEqual(here.slice(0, 3));
  expect(await near([1, 2], 1, world)).toEqual([["Elsewhere", "1.00"]]);
});
