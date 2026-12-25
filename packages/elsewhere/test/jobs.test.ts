import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../example/convex/_generated/api.js";
import { MINUTE, start } from "./setup.js";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

test("a world has its own jobs in the list, and knows what became of each", async () => {
  const t = start();
  const tea = await t.mutation(api.shop.place, { dish: "Tea" });
  const world = await t.mutation(api.worlds.open, { name: "plan" });
  const clock = Date.now();
  await t.mutation(api.worlds.setClock, { id: world, to: clock });
  await t.mutation(api.shop.cancel, { order: tea, customer: "Mia", world });
  await t.mutation(api.shop.place, { dish: "Soup", world });
  await t.mutation(api.worlds.advance, { id: world, to: clock + 12 * MINUTE });

  const jobs = async (world?: string) =>
    (await t.query(api.allowed.jobs, { world } as {})).map(({ name, scheduledTime, state }) => [
      name,
      Math.round((scheduledTime - clock) / MINUTE),
      state.kind,
    ]);
  const real = await jobs();
  const name = real[0]![0];
  expect(real[0]).toEqual([name, 10, "pending"]);
  // What an order schedules next has the same name whether the world's clock ran it or the real one.
  const inner = await t.mutation(api.worlds.open, { name: "inside", from: world });
  for (const id of [world, inner]) {
    expect(await jobs(id)).toEqual([
      [name, 10, "canceled"],
      [name, 10, "success"],
      [name, 20, "pending"],
    ]);
  }
});

test("a job that a world scheduled can be looked up by the id the world got for it", async () => {
  const t = start();
  const world = await t.mutation(api.worlds.open, { name: "plan" });
  const order = await t.mutation(api.shop.place, { dish: "Tea", world });
  const state = () => t.query(api.shop.reminder, { order, world });
  expect(await state()).toBe("pending");
  await t.mutation(api.shop.cancel, { order, customer: "Mia", world });
  expect(await state()).toBeNull();
});
