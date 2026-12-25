/**
 * Two people use the app at once, each in a zone of their own and with eight worlds open. One of them makes real
 * changes. How often do the functions of the other one start over? Convex knows: its log has every run of a function,
 * and what made it run again.
 */
import { readdirSync, readFileSync } from "node:fs";
import { ConvexClient, type ConvexHttpClient } from "convex/browser";
import { api } from "./convex/_generated/api.js";

const { bench, shop, worlds } = api;
const WORLDS = 8;
const STEPS = 5;
const CHANGES = 20;
/** This client sends one change after the other, unless told otherwise. */
const atOnce = { skipQueue: true };
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

export async function neighbours(client: ConvexHttpClient, url: string) {
  const mine = await moveIn(client, 1001);
  const theirs = await moveIn(client, 1002);
  const change = ({ zone }: Visitor) =>
    client.mutation(shop.hire, { zone, name: "New here", dish: "Dosa" }, atOnce);
  const log = functionLog(url);

  // My eight worlds are on a screen.
  const screen = new ConvexClient(url);
  for (const world of mine.worlds) screen.onUpdate(shop.zone, { zone: mine.zone, world }, () => {});
  await wait(1500);
  const asked = async (who: Visitor, changes: number) => {
    log.start();
    for (let n = 0; n < changes; n++) await change(who);
    await wait(1500);
    return (await log.stop("shop:zone")).filter(({ cachedResult }) => !cachedResult).length;
  };
  const byThem = await asked(theirs, CHANGES);
  const byMe = await asked(mine, 1); // to be sure that this counts anything
  await screen.close();

  // My eight worlds are at work, all at once, while the other one makes a real change ten times a second.
  log.start();
  let working = true;
  let failed = 0;
  const other = (async () => {
    while (working) await Promise.all([change(theirs), wait(100)]);
  })();
  await Promise.all(
    mine.worlds.map(async (world) => {
      for (let n = 0; n < STEPS; n++) {
        await client.mutation(shop.balance, { zone: mine.zone, world }, atOnce).catch(() => failed++);
      }
    }),
  );
  working = false;
  await other;
  await wait(500);
  const startedOver = (await log.stop("shop:balance")).filter(({ occInfo }) => occInfo).length;

  for (const id of [...mine.worlds, ...theirs.worlds]) await client.mutation(worlds.discard, { id });
  return { changes: CHANGES, reruns: { byThem, byMe }, steps: WORLDS * STEPS, startedOver, failed };
}

type Visitor = Awaited<ReturnType<typeof moveIn>>;

async function moveIn(client: ConvexHttpClient, zone: number) {
  await client.mutation(bench.fill, { zone, rows: 10 });
  const open = (_: unknown, n: number) => client.mutation(worlds.open, { name: `Zone ${zone}, plan ${n}` });
  return { zone, worlds: await Promise.all(Array.from({ length: WORLDS }, open)) };
}

/** `occInfo` is there when a run came too late, because something it had read was written in the meantime. */
type Entry = { kind: string; identifier: string; cachedResult?: boolean; occInfo?: object | null };

/** What the dashboard shows as the log. A local deployment keeps the key to it next to its data. */
function functionLog(url: string) {
  const root = new URL("../.convex/local/", import.meta.url).pathname;
  const config = readdirSync(root, { recursive: true, encoding: "utf8" }).find((file) =>
    file.endsWith("config.json"),
  )!;
  const { adminKey } = JSON.parse(readFileSync(root + config, "utf8")) as { adminKey: string };
  let since = 0;
  return {
    start: () => void (since = Date.now()),
    /** Every run of one function since the start. */
    async stop(name: string) {
      const headers = { authorization: `Convex ${adminKey}` };
      const answer = await fetch(`${url}/api/stream_function_logs?cursor=${since}`, { headers });
      if (!answer.ok) throw new Error(`The log answered ${answer.status}.`);
      const { entries } = (await answer.json()) as { entries: Entry[] };
      if (entries.length >= 1000)
        throw new Error("There is more in the log than one answer holds, so counting it would be wrong.");
      return entries.filter(
        ({ kind, identifier }) => kind === "Completion" && identifier.replace(".js", "") === name,
      );
    },
  };
}
