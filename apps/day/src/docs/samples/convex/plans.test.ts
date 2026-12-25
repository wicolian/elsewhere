// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { register } from "convex-elsewhere/test";
import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.*s");

test("a plan touches nothing until you keep it", async () => {
  const t = convexTest(schema, modules);
  register(t);
  const load = async (world?: string) =>
    (await t.query(api.shop.couriers, { zone: "north", world })).map((one) => one.load);

  const ana = { name: "Ana", zone: "north", load: 9 };
  const courier = await t.run((ctx) => ctx.db.insert("couriers", ana));
  const world = await t.mutation(api.plans.tryIt, { courier });
  expect(await load()).toEqual([9]);
  expect(await load(world)).toEqual([0]);

  await t.mutation(api.plans.keep, { id: world });
  expect(await load()).toEqual([0]);
});
