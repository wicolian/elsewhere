import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../example/convex/_generated/api.js";
import { start } from "./setup.js";

let t: ReturnType<typeof start>;
let server: Server;
let url: string;
let world: string;
/** What arrived outside. */
let calls: string[];

beforeEach(async () => {
  t = start();
  calls = [];
  server = createServer(({ method, url }, answer) => {
    calls.push(`${method} ${url}`);
    answer.end("hello");
  });
  await new Promise<void>((go) => server.listen(0, "127.0.0.1", go));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  world = await t.mutation(api.worlds.open, { name: "plan" });
});
afterEach(() => {
  vi.unstubAllEnvs();
  server.closeAllConnections();
  server.close();
});

const refusal = { data: { code: "NOT_IN_A_WORLD", message: expect.stringContaining("ctx.effect") } };

test.each(["fetch", "http", "socket"] as const)(
  "an action in a world cannot call out with %s, and one in reality next to it can",
  async (way) => {
    const call = (world?: string) => t.action(api.outsideInNode.call, { url, way, world });
    const inside = expect(call(world)).rejects.toMatchObject(refusal);
    await expect(call()).resolves.toBe("hello");
    await inside;
    expect(calls).toHaveLength(1);
  },
);

test("only the calls that the app lets through leave a world", async () => {
  const call = (method: string, path = "/") => t.action(api.allowed.call, { url: url + path, method, world });
  await expect(call("GET")).resolves.toBe("hello");
  await expect(call("post")).rejects.toMatchObject(refusal);
  await expect(call("GET", "/secret")).rejects.toMatchObject(refusal);
  expect(calls).toEqual(["GET /"]);
});

test("an action in a world may ask Convex for a service token, and its own deployment for nothing else", async () => {
  const token = "/api/actions/create_service_token";
  const call = (path: string) => t.action(api.outsideInNode.call, { url: url + path, way: "fetch", world });
  await expect(call(token)).rejects.toMatchObject(refusal);
  vi.stubEnv("CONVEX_CLOUD_URL", url);
  await expect(call(token)).resolves.toBe("hello");
  await expect(call("/api/mutation")).rejects.toMatchObject(refusal);
  expect(calls).toEqual([`GET ${token}`]);
});

test("an HTTP action runs in the world that its address names, and nowhere if that is closed", async () => {
  const order = async (dish: string, world?: string) => {
    const answer = await t.fetch(`/orders${world ? `?world=${world}` : ""}`, { method: "POST", body: dish });
    return answer.ok ? await answer.json() : answer.status;
  };
  expect(await order("Tea", world)).toEqual(["Tea"]);
  expect(await order("Soup")).toEqual(["Soup"]);
  expect(await order("Bread", world)).toEqual(["Tea", "Bread"]);
  await t.mutation(api.worlds.discard, { id: world });
  expect([await order("Rice", world), await order("Rice", "nowhere")]).toEqual([410, 404]);
  expect(await order("Rice")).toEqual(["Soup", "Rice"]);
});
