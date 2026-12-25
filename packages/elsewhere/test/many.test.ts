import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../example/convex/_generated/api.js";
import { start } from "./setup.js";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

test("what hundreds of rows were is kept for the worlds that saw them, and forgotten with the last one", async () => {
  const t = start();
  const item = { a: 1, b: "x", deep: { c: 1 } };
  const rows = await t.mutation(api.lab.write, {
    writes: Array.from({ length: 300 }, () => ({ op: "insert" as const, item })),
  });
  const world = await t.mutation(api.worlds.open, { name: "plan" });
  const setAll = (a: number, some = rows) =>
    t.mutation(api.lab.write, { writes: some.map((row) => ({ op: "patch" as const, id: row!._id, a })) });
  await setAll(2);
  await setAll(3, rows.slice(0, 5));
  const count = async (world?: string) =>
    (await t.query(api.lab.look, { a: [1, 2, 3], ids: [], world })).count;
  expect([await count(), await count(world)]).toEqual([
    [0, 295, 5],
    [300, 0, 0],
  ]);

  await t.mutation(api.worlds.discard, { id: world });
  await t.settle();
  const left = await t.inside(async (ctx) =>
    Promise.all((["history", "filed"] as const).map((table) => ctx.db.query(table).first())),
  );
  expect(left).toEqual([null, null]);
});
