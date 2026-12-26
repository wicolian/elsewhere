// @vitest-environment node
// What a model did not spend comes back, once, and only when it is counted.
import { expect, test } from "vitest";
import { internal } from "./_generated/api";
import { limiter, SPEND_PER_DAY } from "./limits";
import { app } from "./test.setup";

test("money that nobody spent is there again after it was counted, and is counted once", async () => {
  const { t } = app();
  const take = (count: number) =>
    t.run(async (ctx) => (await limiter.limit(ctx, "modelSpend", { count })).ok);
  const quarter = SPEND_PER_DAY / 4;
  // Which part of the purse is opened is left to chance, so it is opened until nothing is left in any of them.
  const empty = async () => {
    let got = 0;
    for (let misses = 0; misses < 25;) (await take(quarter)) ? (got += 1) : (misses += 1);
    return got;
  };
  expect(await empty()).toBe(4);
  for (let i = 0; i < 8; i++)
    await t.mutation(internal.purse.giveBack, { purse: "modelSpend", unused: quarter / 2 });
  await t.mutation(internal.purse.giveBack, { purse: "shopSpend", unused: 5 });
  expect(await empty()).toBe(0);
  await t.mutation(internal.purse.count, {});
  expect(await empty()).toBeGreaterThan(0);
  await t.mutation(internal.purse.count, {});
  expect(await empty()).toBe(0);
});
