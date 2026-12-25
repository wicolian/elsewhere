import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { check, type Client } from "../example/check.js";
import { start } from "./setup.js";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

// The same check runs against a real Convex in example/prove.ts. If one fails, its seed plays it again.
test.each([1, 2, 3, 4, 5, 6, 7, 8])(
  "every world reads like a plain copy of the data (seed %i)",
  async (seed) => {
    const t = start();
    const seen = await check(t as unknown as Client, { seed, steps: 80, tidy: t.tidy });
    await t.settle();
    // Everything is discarded by now, so nothing may be left behind.
    const left = await t.inside(async (ctx) => [
      ...(await ctx.db.query("history").collect()),
      ...(await ctx.db.query("overlay").collect()),
      ...(await ctx.db.query("held").collect()),
    ]);
    expect(left).toEqual([]);
    expect(seen.worlds).toBeGreaterThan(0);
  },
);
