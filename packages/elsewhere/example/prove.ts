/**
 * Every claim in the README, on a real Convex, with the numbers printed.
 *
 *   npx convex dev      in one terminal
 *   pnpm prove          in another
 *
 * It empties the example's tables first. Times are whole round trips over HTTP, so an empty query is there to compare with.
 */
import { ConvexHttpClient } from "convex/browser";
import { again } from "./again.ts";
import { check } from "./check.ts";
import { api } from "./convex/_generated/api.js";
import { neighbours } from "./neighbours.ts";

const ROWS = 10_000;
const TIMES = 30;

const url = process.env.CONVEX_URL!;
const client = new ConvexHttpClient(url);
const { bench, shop, worlds } = api;

type Cost = { read: number; written: number; queries: number };
const count = (of: (typeof bench.cost)["_args"]["of"]): Promise<Cost> => client.mutation(bench.cost, { of });

/** The middle of many runs of each, in milliseconds. They take turns, so a busy moment is not held against one of them. */
async function time<Name extends string>(runs: Record<Name, () => Promise<unknown>>, times = TIMES) {
  const took = {} as Record<Name, number[]>;
  for (let n = 0; n < times; n++) {
    for (const name in runs) {
      const start = performance.now();
      await runs[name]();
      (took[name] ??= []).push(performance.now() - start);
    }
  }
  const middle = {} as Record<Name, number>;
  for (const name in took) middle[name] = took[name].sort((a, b) => a - b)[times >> 1]!;
  return middle;
}

const table: string[] = [];
const note = (what: string, ms: number, cost?: Cost) =>
  void table.push(`| ${what} | ${ms.toFixed(1)} | ${cost?.read ?? ""} | ${cost?.written ?? ""} |`);

function claim(what: string, holds: boolean) {
  console.log(`${holds ? "ok  " : "NOT "} ${what}`);
  if (!holds) process.exitCode = 1;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const discardAll = async () => {
  for (;;) {
    const open = await client.query(worlds.list, { state: "open", parent: null, limit: 50 });
    if (open.length === 0) return;
    for (const { id } of open) await client.mutation(worlds.discard, { id });
  }
};
const open = (name: string) => client.mutation(worlds.open, { name });

// A shop with ten couriers.
await discardAll();
while (await client.mutation(bench.clear, {}));
await client.mutation(bench.fill, { zone: 1, rows: 10 });
const small = { ...(await time({ open: () => open("Small") })), cost: await count({ do: "open" }) };
await discardAll();

// And with ten thousand more.
for (let n = 0; n < ROWS; n += 2000) await client.mutation(bench.fill, { zone: 1, rows: 2000 });
const couriers = (await client.query(shop.quietest, { zone: 1, count: 200 })).map(({ _id }) => _id);

// Never the same twice: Convex skips a write that changes nothing, and answers a query it has seen from its cache.
let turn = 0;
const next = () => ({ courier: couriers[++turn % couriers.length]!, load: 1000 + turn });
const look = (world?: string) => client.query(bench.look, { nonce: ++turn, zone: 1, count: 10, world });
const read = (world?: string) => count({ do: "read", zone: 1, count: 10, world });

const closed = {
  ...(await time({
    nothing: () => client.query(bench.look, { nonce: ++turn, zone: -1, count: 10 }),
    plain: () => client.mutation(bench.plainSetLoad, next()),
    write: () => client.mutation(shop.setLoad, next()),
    read: () => look(),
  })),
  plainCost: await count({ do: "plain write", ...next() }),
  writeCost: await count({ do: "write", ...next() }),
  readCost: await read(),
};
note("Nothing: a query that finds no rows", closed.nothing);
note("Read `take(10)` in reality", closed.read, closed.readCost);
note("Write one row, plain Convex", closed.plain, closed.plainCost);
note("Write one row, no world open", closed.write, closed.writeCost);

const large = { ...(await time({ open: () => open("Large") })), cost: await count({ do: "open" }) };
await discardAll();

const plan = await open("Plan");
const before = await client.query(shop.quietest, { zone: 1, count: 100, world: plan });
const opened = {
  ...(await time({ write: () => client.mutation(shop.setLoad, next()), read: () => look(plan) })),
  writeCost: await count({ do: "write", ...next() }),
};
const after = await client.query(shop.quietest, { zone: 1, count: 100, world: plan });
await client.mutation(worlds.refresh, { id: plan });
const caughtUp = await client.query(shop.quietest, { zone: 1, count: 100, world: plan });
const reality = await client.query(shop.quietest, { zone: 1, count: 100 });
await discardAll();
note("Write one row, one world open", opened.write, opened.writeCost);
note(`Open a world on ${(ROWS + 10).toLocaleString("en")} rows`, large.open, large.cost);

const fresh = await open("Fresh");
const untouched = { ...(await time({ read: () => look(fresh) })), cost: await read(fresh) };
note("Read `take(10)` in a new world", untouched.read, untouched.cost);
const inWorld = {
  ...(await time({ write: () => client.mutation(shop.setLoad, { ...next(), world: fresh }) }, 99)),
};
note("Write one row in a world", inWorld.write, await count({ do: "write", ...next(), world: fresh }));
const changed = { ...(await time({ read: () => look(fresh) })), cost: await read(fresh) };
note("Read `take(10)` with 100 rows changed there", changed.read, changed.cost);
await discardAll();

// Worlds that changed different rows, so they all merge.
const merges = await Promise.all([1, 2, 3, 4, 5, 6].map((n) => open(`Merge ${n}`)));
for (const world of merges)
  for (let n = 0; n < 20; n++) await client.mutation(shop.setLoad, { ...next(), world });
const last = merges.pop()!;
const catching = await time({ refresh: () => client.mutation(worlds.refresh, { id: last }) }, merges.length);
note("Refresh a world with 20 changed rows", catching.refresh, await count({ do: "refresh", id: last }));
const merging = await time(
  { merge: () => client.mutation(worlds.merge, { id: merges.pop()! }) },
  merges.length,
);
note("Merge a world with 20 changed rows", merging.merge, await count({ do: "merge", id: last }));
const merged = await client.query(worlds.get, { id: last });
const onScreen = await client.query(shop.zone, { zone: 1, world: { onScreen: last } } as never);

// An evening in a world: an order cooks and goes out, a customer is told something, a text is planned for later.
const hour = 60 * 60 * 1000;
const evening = await client.mutation(worlds.open, { name: "Evening", clock: 0 });
const tea = await client.mutation(shop.place, { dish: "Tea", world: evening });
const soup = await client.mutation(shop.place, { dish: "Soup", world: evening });
await client.mutation(shop.cancel, { order: soup, customer: "Mia", world: evening });
await client.mutation(shop.remind, { order: tea, customer: "Ned", at: hour, world: evening });
const lived = await client.mutation(worlds.advance, { id: evening, to: 3 * hour });
const [{ counts }, dreamt] = await Promise.all([
  client.query(worlds.review, { world: evening }),
  client.query(shop.orders, { world: evening } as {}),
]);
const texts = async () => (await client.query(shop.outbox, {})).length;
const quiet = await texts();
const kept = await client.mutation(worlds.merge, { id: evening });
for (let n = 0; n < 50 && (await texts()) < quiet + 2; n++)
  await new Promise((next) => setTimeout(next, 100));
await new Promise((next) => setTimeout(next, 500));
const sent = (await texts()) - quiet;

// Someone else uses the app at the same time.
const beside = await neighbours(client, url);

console.log("The claims");
claim(
  "opening a world copies no rows: 10 rows or 10,000, it reads and writes the same",
  same(large.cost, small.cost),
);
claim(
  "take(10) in a world does not read the table",
  untouched.cost.read < 20 && changed.cost.read < 20 + 2 * 100,
);
claim(
  `with no world open, a write pays ${closed.writeCost.read - closed.plainCost.read} more document read and writes nothing extra`,
  closed.writeCost.written === closed.plainCost.written,
);
claim(`reality changed ${TIMES + 1} rows and the open world still reads the same`, same(before, after));
claim("after a refresh it reads what reality reads", same(caughtUp, reality) && !same(caughtUp, after));
claim(
  "a merged world is closed, and a screen that shows it is told so without an error",
  merged?.state === "merged" && same(onScreen, { elsewhere: "world closed" }),
);
claim(
  "three hours pass in a world at once, and only its own jobs run",
  lived.ran === 2 && lived.done && dreamt.find(({ _id }) => _id === tea)?.status === "done",
);
claim(
  "two texts are held, and go out once each when it merges",
  counts.held === 2 && kept.ok && kept.sent === 2 && sent === 2,
);

claim(
  `${beside.changes} real changes by someone else made my 8 live worlds run again ${beside.reruns.byThem} times, one of my own ${beside.reruns.byMe} times`,
  beside.reruns.byThem === 0 && beside.reruns.byMe === 8,
);
claim(
  `and of ${beside.steps} steps in my worlds meanwhile, ${beside.startedOver} started over and ${beside.failed} failed`,
  beside.startedOver === 0 && beside.failed === 0,
);

// The same random check as in the tests, on the real thing.
const seed = Date.now() % 100_000;
const seen = await check(client, { seed, steps: 60 });
claim(
  `${seen.reads} random reads across ${seen.worlds} worlds match plain copies of the data ` +
    `(seed ${seed}, ${seen.writes} writes, ${seen.refreshes} refreshes, ${seen.merges} merges, ${seen.clashes} clashes)`,
  true,
);
const redone = await again(client, { seed, rounds: 8 });
claim(
  `with checkReads, ${redone.merged} merges left what running everything again would have left, and ` +
    `${redone.asked} had something to ask (seed ${seed})`,
  redone.merged > 0,
);

console.log(
  `\nThe costs (Node ${process.version}, middle of ${TIMES} runs, milliseconds include the HTTP round trip)\n`,
);
console.log("| | ms | documents read | documents written |\n|---|---:|---:|---:|");
console.log(table.join("\n"));
console.log(`\nOpening a world on 10 rows took ${small.open.toFixed(1)} ms.`);
