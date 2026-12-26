import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../example/convex/_generated/api.js";
import { MINUTE, start } from "./setup.js";

let t: ReturnType<typeof start>;
beforeEach(() => {
  vi.useFakeTimers();
  t = start();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const MODERN = "2026-07-28";
const meta = {
  "io.modelcontextprotocol/protocolVersion": MODERN,
  "io.modelcontextprotocol/clientCapabilities": {},
  "io.modelcontextprotocol/clientInfo": { name: "a-test", version: "1" },
};

/** One request as a program of today sends it. `headers` and `params` can spoil it. */
async function ask(path: string, method: string, params: object = {}, headers: Record<string, string> = {}) {
  const answer = await t.fetch(path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "mcp-protocol-version": MODERN,
      "mcp-method": method,
      ...("name" in params && { "mcp-name": String(params.name) }),
      ...headers,
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: { _meta: meta, ...params } }),
  });
  return { status: answer.status, ...((await answer.json()) as { result?: any; error?: any }) };
}

/** An agent that was let in, and what it can do. */
async function agent(customer = "Priya", ttl?: number) {
  const { id, path } = await t.mutation(api.door.invite, { customer, ttl });
  const call = async (name: string, args: object = {}) => {
    const { result, error } = await ask(path, "tools/call", { name, arguments: args });
    if (error) throw new Error(error.message);
    return { says: result.content[0].text as string, isError: result.isError as boolean };
  };
  return { id, path, call, seen: async () => (await t.query(api.door.look, { id }))! };
}
const loads = async () => (await t.query(api.shop.zone, { zone: 1 })).map(({ load }) => load);
const signed = async (world?: string) =>
  (await t.query(api.shop.zone, { zone: 9, ...(world && { world }) })).map(({ name }) => name);

test("what an agent does is real once a person has said so, and not before", async () => {
  const { courier, order } = await t.mutation(api.shop.hire, { name: "Ana", zone: 1, dish: "Soup" });
  const { id, path, call, seen } = await agent();
  await call("set_load", { courier, load: 7 });
  await call("cancel", { order });
  expect(await call("couriers", { zone: 1 })).toMatchObject({ says: expect.stringContaining('"load":7') });
  const { says } = await call("what_changed");
  expect(JSON.parse(says)).toMatchObject({
    changes: [
      { table: "couriers", fields: { load: { from: 1, to: 7 } } },
      { table: "orders", fields: { status: { from: "out", to: "cancelled" } } },
    ],
    waiting: [{ label: "Tell Priya their Soup is cancelled" }],
  });

  // It can ask as much as it likes, and there is nothing it could call to decide.
  await call("ask_a_person", { says: "Ana can take more." });
  expect(await seen()).toMatchObject({ asked: "Ana can take more.", moves: 2 });
  const { tools } = (await ask(path, "tools/list")).result;
  for (const { name } of tools as { name: string }[]) if (name !== "start_over") await call(name);
  expect(await loads()).toEqual([1]);
  expect((await seen()).world?.state).toBe("open");

  // The agent goes on after the person has looked, and they are asked to look again.
  const { moves } = await seen();
  await call("set_load", { courier, load: 99 });
  expect(await t.mutation(api.door.keep, { id, seen: moves })).toMatchObject({ ok: false, moved: true });
  expect(await loads()).toEqual([1]);
  expect(await t.mutation(api.door.keep, { id, seen: moves + 1 })).toMatchObject({ ok: true, sent: 1 });
  expect(await loads()).toEqual([99]);
});

test("two agents do not see each other", async () => {
  const { courier } = await t.mutation(api.shop.hire, { name: "Ana", zone: 1, dish: "Soup" });
  const [one, other] = [await agent(), await agent()];
  await one.call("set_load", { courier, load: 7 });
  expect((await other.call("couriers", { zone: 1 })).says).toContain('"load":1');
  expect((await other.seen()).calls).toHaveLength(1);
});

test("a copy that a person closed takes nothing more, and a new one knows nothing of it", async () => {
  const { courier } = await t.mutation(api.shop.hire, { name: "Ana", zone: 1, dish: "Soup" });
  const { id, call, seen } = await agent();
  await call("set_load", { courier, load: 7 });
  await t.mutation(api.door.throwAway, { id });
  expect(await call("set_load", { courier, load: 8 })).toMatchObject({ isError: true });
  await expect(t.mutation(api.door.keep, { id, seen: 1 })).rejects.toThrow(/nothing of this agent/);
  expect((await call("what_changed")).says).toMatch(/thrown away/);

  await call("start_over");
  expect((await call("couriers", { zone: 1 })).says).toContain('"load":1');
  expect(await seen()).toMatchObject({ moves: 0, world: { state: "open" } });
  expect(await loads()).toEqual([1]);
});

test("an agent cannot say on whose behalf it works, choose a world or hear what we add to its calls", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { call, seen } = await agent("Priya");
  for (const more of [{ customer: "Omar" }, { world: "reality" }, JSON.parse('{ "__proto__": {} }')])
    expect(await call("sign", { word: "hi", ...more })).toMatchObject({ isError: true });
  await call("sign", { word: "hi" });
  const { world } = await seen();
  expect(await signed(world!.id)).toEqual(["Priya: hi"]);

  // A refusal is told as it is. A fault is not, and neither leaves anything behind.
  expect(await call("sign", { word: "too much" })).toEqual({
    says: "That is a word we do not sign.",
    isError: true,
  });
  expect((await call("sign", { word: "broken" })).says).not.toContain("Priya");
  expect(JSON.stringify((await seen()).calls)).not.toContain("Priya");
  expect(await signed(world!.id)).toEqual(["Priya: hi"]);
  expect(await signed()).toEqual([]);
});

test("a function that knows nothing of worlds does nothing for an agent", async () => {
  const { call } = await agent();
  expect(await call("forget")).toMatchObject({ isError: true, says: expect.stringMatching(/real rows/) });
  expect(await t.run((ctx) => ctx.db.query("items").collect())).toEqual([]);
});

test("an address works for its time and for nobody who guesses", async () => {
  const { courier } = await t.mutation(api.shop.hire, { name: "Ana", zone: 1, dish: "Soup" });
  const { id, path, call, seen } = await agent("Priya", 10 * MINUTE);
  const guess = path.slice(0, -1) + (path.endsWith("0") ? "1" : "0");
  for (const wrong of [guess, "/mcp/", `/mcp/${id}`, `${path}/x`])
    expect(await ask(wrong, "tools/list")).toMatchObject({ status: 404 });

  await call("set_load", { courier, load: 7 });
  vi.advanceTimersByTime(10 * MINUTE);
  for (const [tool, args] of [
    ["set_load", { courier, load: 8 }],
    ["start_over", {}],
  ] as const)
    expect(await call(tool, args)).toMatchObject({ isError: true, says: expect.stringMatching(/new one/) });
  // A person who comes back a little late still finds what it did.
  expect(await t.mutation(api.door.keep, { id, seen: (await seen()).moves })).toMatchObject({ ok: true });
  expect(await loads()).toEqual([7]);
});

test("the app can say that it is too much", async () => {
  const { call } = await agent();
  for (let n = 0; n < 20; n++) await call("couriers", { zone: 1 });
  for (const tool of ["what_changed", "ask_a_person"])
    expect(await call(tool, tool === "ask_a_person" ? { says: "Please" } : {})).toMatchObject({
      says: expect.stringMatching(/a lot of calls/),
      isError: true,
    });
});

test("programs that begin with a handshake are answered in the version they speak", async () => {
  const { path } = await agent();
  const send = async (body: object, headers = {}) => {
    const init = { method: "POST", headers: { "content-type": "application/json", ...headers } };
    const answer = await t.fetch(path, { ...init, body: JSON.stringify({ jsonrpc: "2.0", ...body }) });
    const text = await answer.text();
    return { status: answer.status, ...(text && JSON.parse(text)) };
  };
  const hello = (protocolVersion: string) =>
    send({
      id: 1,
      method: "initialize",
      params: { protocolVersion, capabilities: {}, clientInfo: { name: "old" } },
    });
  expect((await hello("2025-06-18")).result.protocolVersion).toBe("2025-06-18");
  expect((await hello("2024-11-05")).result.protocolVersion).toBe("2025-11-25");
  expect(await send({ method: "notifications/initialized" })).toEqual({ status: 202 });
  const list = await send({ id: 2, method: "tools/list" }, { "mcp-protocol-version": "2025-06-18" });
  expect(list.result.tools).toHaveLength(8);
  expect((await t.fetch(path, { method: "GET" })).status).toBe(405);
});

test.each([
  [
    "a version nobody speaks",
    { "mcp-protocol-version": "1900-01-01" },
    { _meta: { ...meta, "io.modelcontextprotocol/protocolVersion": "1900-01-01" } },
    400,
    -32022,
  ],
  ["a header that says something else than the body", { "mcp-method": "tools/call" }, {}, 400, -32020],
  ["a version in the header alone", {}, { _meta: undefined }, 400, -32602],
  ["a web page we do not know", { origin: "https://elsewhere.example" }, {}, 403, -32600],
  ["what a form can send", { "content-type": "text/plain" }, {}, 415, -32600],
  ["more than anybody has to say", {}, { more: "x".repeat(30_000) }, 413, -32600],
])("%s is turned away in the words of the protocol", async (_, headers, params, status, code) => {
  const { path } = await agent();
  expect(await ask(path, "tools/list", params, headers as Record<string, string>)).toMatchObject({
    status,
    error: { code },
  });
});
