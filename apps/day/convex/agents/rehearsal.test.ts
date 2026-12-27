import { expect, test, vi } from "vitest";
import { rehearse } from "./rehearsal";

// It fails without a word to anybody, and then every first visitor waits five seconds longer.
test("a server that has just started goes through all the work, and only once", async () => {
  const warned = vi.spyOn(console, "warn"),
    asked = vi.spyOn(globalThis, "fetch");
  await rehearse();
  expect(warned).not.toHaveBeenCalled();
  const planners = asked.mock.calls.length;
  expect(planners).toBeGreaterThanOrEqual(8);
  await rehearse();
  expect(asked).toHaveBeenCalledTimes(planners);
});
