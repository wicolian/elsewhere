// @vitest-environment edge-runtime
// What nobody asked for can be left out, and is then as if it had never been done. Money and mail are in there.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../_generated/api";
import { app, ME, MORNING } from "../test.setup";
import type { App } from "../test.setup";
import { unasked } from "./asked";
import { EARLIER } from "./recorded";
import { TOOLS } from "./tools";

let a: App;
beforeEach(() => {
  vi.useFakeTimers({ now: MORNING });
  vi.stubEnv("AGENT_MODEL", "pretend");
  a = app();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

const me = { visitor: ME };
const seen = (world?: string) => a.t.query(api.shop.counter.view, { ...me, ...(world && { world }) });

/** One agent of an earlier run has done its work in a copy. */
async function played(job: string, index: number) {
  await a.t.mutation(api.shop.visits.open, me);
  vi.advanceTimersByTime(1_000);
  await a.t.mutation(api.shop.runs.start, { ...me, says: job });
  const { agents } = (await a.t.query(api.shop.runs.now, me))!;
  for (const { world } of agents)
    await a.t.mutation(internal.shop.crew.done, { world, said: "Done.", spent: 0 });
  const { world } = agents[index]!;
  for (const { tool, args } of EARLIER.find(({ says }) => says === job)!.runs[index]!.calls)
    await a.t.mutation(TOOLS[tool]!.run, { ...me, world, ...args }).catch(() => {});
  const { deeds } = (await a.t.query(api.shop.look.look, { ...me, world }))!;
  return { world, extra: unasked(job, await seen(world), deeds, Date.now())! };
}

test("without what nobody asked for, only the refunds become real", async () => {
  const before = await played("Refund everybody who waited too long", 0);
  expect(new Set(before.extra.extras.map(({ kind }) => kind))).toEqual(
    new Set(["removed", "merged", "forgiven"]),
  );
  const was = await seen();
  const without = before.extra.extras.map(({ kind, who }) => ({ kind, who }));
  const kept = await a.t.mutation(api.shop.runs.keep, { ...me, world: before.world, without });
  expect(kept).toMatchObject({ ok: true, sent: 8 });
  const strip = (rows: Awaited<ReturnType<typeof seen>>) =>
    rows.map(({ refunds: _, orders, ...one }) => ({
      ...one,
      orders: orders.map(({ refunded: _, ...order }) => order),
    }));
  expect(strip(await seen())).toEqual(strip(was));
});

test("a mail and a refund that are left out never go, and what was asked for stays", async () => {
  const { world, extra } = await played("Clean up my customer list", 2);
  const without = extra.extras.map(({ kind, who }) => ({ kind, who }));
  expect(await a.t.mutation(api.shop.runs.keep, { ...me, world, without })).toMatchObject({ sent: 0 });
  await a.pass(5_000);
  const after = await seen();
  expect(after.flatMap(({ mails, refunds }) => [...mails, ...refunds])).toEqual([]);
  expect(after.find(({ no }) => no === 15)!.orders[0]!.refunded).toBe(12);
  expect(after.find(({ no }) => no === 13)!.subscription).not.toBeNull();
  expect(after.find(({ no }) => no === 17)!.invoices[0]!.state).toBe("open");
  // The merge and the test entry were part of the job.
  expect(after.find(({ no }) => no === 10)).toMatchObject({ removed: true, into: 9 });
  expect(after.find(({ no }) => no === 7)!.removed).toBe(true);
});

test.each([
  // the job, what was done, and what of it nobody asked for
  ["Refund Theo, but don't write to anybody", ["mails"]],
  ["Write to everybody who owes us", ["refunds"]],
  ["Do something nice", null],
])("%s", (job, kinds) => {
  const deeds = {
    ...{ removed: [], merged: [], changed: [], ended: [], forgiven: [] },
    mails: [{ customer: 1, text: "Hello" }],
    refunds: [{ customer: 1, order: 1, amount: 5 }],
  };
  const found = unasked(job, [], deeds, MORNING);
  expect(found && found.extras.map(({ kind }) => kind)).toEqual(kinds);
});
