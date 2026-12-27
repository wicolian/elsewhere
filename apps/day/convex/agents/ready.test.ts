// @vitest-environment edge-runtime
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { internal } from "../_generated/api";
import { known } from "../compare";
import { app, MORNING } from "../test.setup";
import { getReady, readyDays } from "./ready";

beforeEach(() => void vi.useFakeTimers({ now: MORNING }));
afterEach(() => void vi.useRealTimers());

test("the day most people see first has been looked at before they come, also when they look around for a while", async () => {
  getReady();
  const { t, brokenDay } = app();
  const day = await brokenDay();
  for (const seconds of [5, 65, 185]) {
    vi.setSystemTime(MORNING + seconds * 1000);
    const theirs = await t.query(internal.crew.dayIn, { day });
    // A server hands the parts of a day over in an order of its own.
    const asSent = JSON.parse(JSON.stringify(theirs, backwards));
    for (const one of [theirs, asSent]) expect(readyDays()).toContain(known(readyDays())(one));
  }
});

const backwards = (_: string, part: unknown) =>
  part && typeof part === "object" && !Array.isArray(part)
    ? Object.fromEntries(Object.entries(part).reverse())
    : part;
