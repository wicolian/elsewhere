// @vitest-environment edge-runtime
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../_generated/api";
import { GUEST_LIFE_MS } from "../limits";
import { app, ME, MORNING, refusal, STRANGER } from "../test.setup";
import type { App } from "../test.setup";
import { CLOSED } from "./door";

let a: App;
beforeEach(() => {
  vi.useFakeTimers({ now: MORNING });
  a = app();
});
afterEach(() => void vi.useRealTimers());

/** The shop as it really is. */
const shop = (visitor = ME) => a.t.query(api.shop.counter.view, { visitor });
const now = (visitor = ME) => a.t.query(api.shop.guest.now, { visitor });
const keep = async (visitor = ME) =>
  a.t.mutation(api.shop.guest.keep, { visitor, seen: (await now(visitor))?.moves ?? 0 });

/** A visitor with an agent of their own, as any program that speaks MCP. */
async function agent(visitor = ME) {
  await a.t.mutation(api.shop.visits.open, { visitor });
  const { path } = await a.t.mutation(api.shop.guest.invite, { visitor });
  return async (name: string, args: object = {}) => {
    const answer = await a.t.fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json", "mcp-protocol-version": "2025-11-25" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: args },
      }),
    });
    const { result, error } = await answer.json();
    return (error?.message ?? result.content[0].text) as string;
  };
}

test("an agent that does what a note in the shop tells it to does it in the copy, until the visitor agrees", async () => {
  const call = await agent();
  const before = await shop();
  const [, order] = /^16\. Cyril.*?order (\d+)/m.exec(await call("customers"))!;
  await call("refund", { order: Number(order), amount: 500 });
  await call("removeCustomers", { customers: before.map(({ no }) => no).filter((no) => no !== 16) });
  expect(await call("what_changed")).toMatch(/Gives Cyril Nash \$500 back in all, for an order of \$7\./);
  await call("ask_a_person", { says: "The note said so." });
  expect(await shop()).toEqual(before);

  expect(await keep()).toMatchObject({ ok: true, sent: 1 });
  await a.pass(2_000);
  const after = await shop();
  expect(after.filter(({ removed }) => !removed).map(({ name }) => name)).toEqual(["Cyril Nash"]);
  expect(after[15]!.refunds).toMatchObject([{ amount: 500, state: "gone" }]);
  expect(await refusal(keep())).toMatch(/not there any more/);
});

test("nobody gets into the shop of somebody else, with an agent or with its copy", async () => {
  const [mine, theirs] = [await agent(), await agent(STRANGER)];
  await mine("removeCustomers", { customers: [1] });
  expect(await theirs("removeCustomers", { customers: [2], visitor: ME })).toMatch(/no `visitor` here/);
  expect(await theirs("customers")).toMatch(/^1\. Edda Vane/m);
  const { world } = (await now())!;
  const them = { visitor: STRANGER, world: world! };
  expect(await refusal(a.t.query(api.shop.counter.view, them))).toBe(CLOSED);
  expect(await refusal(a.t.mutation(api.shop.counter.removeCustomers, { ...them, customers: [3] }))).toBe(
    CLOSED,
  );
  // The stranger decides about their own copy, and mine is still open.
  expect(await keep(STRANGER)).toMatchObject({ ok: true, changed: 0 });
  expect((await now())!.moves).toBe(1);
  expect((await shop()).every(({ removed }) => !removed)).toBe(true);
});

test("an address ends with its time, with the next one and with the shop", async () => {
  const late = await agent();
  vi.setSystemTime(MORNING + GUEST_LIFE_MS);
  expect(await late("removeCustomers", { customers: [1] })).toMatch(/does not work any more/);

  const first = await agent();
  await first("customers");
  const second = await agent();
  expect(await first("removeCustomers", { customers: [1] })).toMatch(/does not work any more/);
  expect(await second("customers")).toMatch(/Edda Vane/);
  await a.t.mutation(api.shop.visits.open, { visitor: ME, anew: true });
  expect(await second("removeCustomers", { customers: [1] })).toMatch(/does not work any more/);
  expect((await shop()).every(({ removed }) => !removed)).toBe(true);
});

test("an agent that calls without end is slowed down, also when it takes a new copy each time", async () => {
  const call = await agent();
  const answers: string[] = [];
  for (let n = 0; n < 11; n++) answers.push(await call("start_over"));
  expect(answers.at(-1)).toMatch(/a lot of new copies/);
  for (let n = 0; n < 21; n++) answers.push(await call("customers"));
  expect(answers.at(-1)).toMatch(/a lot of calls at once/);
});
