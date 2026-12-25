/**
 * Two people use the app at once, in a zone each, with eight worlds each. What does one of them cost the other?
 * Convex writes in its log when a function had to start over, and every time a live query was asked again.
 */
import { readdirSync, readFileSync } from "node:fs";
import { ConvexClient, type ConvexHttpClient } from "convex/browser";
import { api } from "./convex/_generated/api.js";

const { bench, shop, worlds } = api;
const WORLDS = 8;
const ROUNDS = 5;
/** This client sends one change after the other, unless told otherwise. */
const atOnce = { skipQueue: true };
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

export async function neighbours(client: ConvexHttpClient, url: string) {
  const [mine, theirs] = await Promise.all([1001, 1002].map((zone) => moveIn(client, zone)));
  const live = new ConvexClient(url);
  const log = functionLog(url);

  // My eight worlds are on a screen, and the other one makes real changes in their own zone.
  for (const world of mine!.worlds) live.onUpdate(shop.zone, { zone: mine!.zone, world }, () => {});
  await wait(1500);
  const change = async ({ zone }: Visitor) => void (await client.mutation(shop.hire, { zone, name: "New here", dish: "Dosa" }, atOnce));
  await log.start();
  for (let n = 0; n < 20; n++) await change(theirs!);
  await wait(1500);
  const asked = (await log.stop()).filter(({ name, cached }) => name === "shop:zone" && !cached).length;
  // The other way round, to be sure that this counts anything: what I change myself, my worlds do look at.
  await log.start();
  await change(mine!);
  await wait(1500);
  const askedByMe = (await log.stop()).filter(({ name, cached }) => name === "shop:zone" && !cached).length;
  await live.close();

  // My eight worlds are at work, and the other one makes a real change ten times a second.
  await log.start();
  let working = true;
  let changes = 0;
  let gaveUp = 0;
  const other = (async () => {
    for (; working; changes++) await Promise.all([change(theirs!), wait(100)]);
  })();
  await Promise.all(
    mine!.worlds.map(async (world) => {
      for (let n = 0; n < ROUNDS; n++) {
        await client.mutation(shop.balance, { zone: mine!.zone, world }, atOnce).catch(() => gaveUp++);
      }
    }),
  );
  working = false;
  await other;
  await wait(500);
  const again = (await log.stop()).filter(({ name, conflict }) => name === "shop:balance" && conflict);
  for (const id of [...mine!.worlds, ...theirs!.worlds]) await client.mutation(worlds.discard, { id });
  return { asked, askedByMe, steps: WORLDS * ROUNDS, again: again.length, gaveUp, over: again.map(({ conflict }) => conflict), changes };
}

type Visitor = Awaited<ReturnType<typeof moveIn>>;
async function moveIn(client: ConvexHttpClient, zone: number) {
  await client.mutation(bench.fill, { zone, rows: 10 });
  const couriers = (await client.query(shop.quietest, { zone, count: 10 })).map(({ _id }) => _id);
  const open = (_: unknown, n: number) => client.mutation(worlds.open, { name: `Zone ${zone}, plan ${n}` });
  return { zone, couriers, worlds: await Promise.all(Array.from({ length: WORLDS }, open)) };
}

type Call = { name: string; cached: boolean; conflict: unknown };
type Entry = { kind: string; identifier: string; cachedResult?: boolean; occInfo?: unknown };

/** What the dashboard shows as the log. A local deployment keeps its key next to its data. */
function functionLog(url: string) {
  const root = new URL("../.convex/local/", import.meta.url).pathname;
  const config = readdirSync(root, { recursive: true, encoding: "utf8" }).find((file) => file.endsWith("config.json"))!;
  const { adminKey } = JSON.parse(readFileSync(root + config, "utf8")) as { adminKey: string };
  let cursor = 0;
  const read = async () => {
    const answer = await fetch(`${url}/api/stream_function_logs?cursor=${cursor}`, { headers: { authorization: `Convex ${adminKey}` } });
    if (!answer.ok) throw new Error(`The log answered ${answer.status}`);
    const { entries, newCursor } = (await answer.json()) as { entries: Entry[]; newCursor: number };
    cursor = newCursor;
    return entries;
  };
  return {
    start: async () => void (cursor = Date.now()),
    async stop(): Promise<Call[]> {
      const entries = await read();
      return entries
        .filter(({ kind }) => kind === "Completion")
        .map(({ identifier, cachedResult, occInfo }) => ({ name: identifier.replace(".js", ""), cached: !!cachedResult, conflict: occInfo }));
    },
  };
}
