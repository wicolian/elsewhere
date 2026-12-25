// Lives the rest of the evening once per lever mix and demand seed, and prints what happened.
// node packages/market-sim/scripts/sweep.ts [cities] [dreams]
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { newCity, onTimePct, pullLever, run, stats } from "../src/index.ts";
import type { CityState, Stats } from "../src/index.ts";

type Pull = [name: string, args: Record<string, unknown>];
const ASK_AT = 138, END = 300;
const all = (name: string, args: Record<string, unknown>, isles = ["saltgate", "kilnhill", "lantern", "reedside", "moonpier"]): Pull[] => isles.map((isle) => [name, { isle, ...args }]);
const ferry: Pull = ["hire_ferry", { ferry: "north", until: 285 }];
const pier: Pull = ["hire_ferry", { ferry: "south", until: 285 }];
const riders = (count: number, until = 285): Pull => ["call_in_riders", { count, until }];
const batch = (size: number): Pull => ["set_batch", { size }];
const pick = (rule: string): Pull => ["set_pick_rule", { rule }];
const popup = (isle: string): Pull => ["open_popup", { isle }];
const move = (isle: string, count: number): Pull => ["move_riders", { isle, count }];
const kiln = (name: string, args: Record<string, unknown>): Pull => [name, { isle: "kilnhill", ...args }];

const MIXES: Record<string, Pull[]> = {
  "Do nothing": [],
  "Kiln Ferry": [ferry],
  "Pier Ferry": [pier],
  "12 extra riders": [riders(12)],
  "2 per trip": [batch(2)],
  "3 per trip": [batch(3)],
  "4 per trip": [batch(4)],
  "Nearest first": [pick("nearest")],
  "Freshest first": [pick("hot")],
  "Fee 7 on Kilnhill": [kiln("set_fee", { coins: 7 })],
  "Fee 8 everywhere": all("set_fee", { coins: 8 }),
  "Promise 36 on Kilnhill": [kiln("set_promise", { minutes: 36 })],
  "Promise 36 everywhere": all("set_promise", { minutes: 36 }),
  "Pause Kilnhill to 9:30": [kiln("pause_orders", { until: 210 })],
  "Pause Kilnhill all night": [kiln("pause_orders", { until: 300 })],
  "Text everyone 15": all("text_customers", { minutes: 15 }),
  "Pop-up on Kilnhill": [popup("kilnhill")],
  "Move 10 to Kilnhill": [move("kilnhill", 10)],
  "Pop-up and 3 local riders": [popup("kilnhill"), move("kilnhill", 3)],
  "Ferry, 2 per trip": [ferry, batch(2)],
  "Ferry, 3 per trip": [ferry, batch(3)],
  "Ferry, 6 riders": [ferry, riders(6)],
  "Ferry, 6 riders, 2 per trip": [ferry, riders(6), batch(2)],
  "Ferry, 2 per trip, promise 30 Kilnhill": [ferry, batch(2), kiln("set_promise", { minutes: 30 })],
  "Kitchens: pop-ups Kiln and Moon, 3 local each, 2 per trip": [popup("kilnhill"), popup("moonpier"), batch(2), move("kilnhill", 3), move("moonpier", 3)],
  "Honest: promise 30 all, text, 2 per trip": [...all("set_promise", { minutes: 30 }), ...all("text_customers", { minutes: 15 }), batch(2)],
  "Thrift: 2 per trip, fee 6 Kiln, promise 30 Kiln": [batch(2), kiln("set_fee", { coins: 6 }), kiln("set_promise", { minutes: 30 })],
  "Promises: ferry, 8 riders, pop-up Kiln, 2 per trip": [ferry, riders(8), popup("kilnhill"), batch(2)],
  "Ferry, pop-up Kiln, 3 local, 2 per trip": [ferry, popup("kilnhill"), move("kilnhill", 3), batch(2)],
  "Ferry, 4 riders, 2 per trip, promise 30 all": [ferry, riders(4), batch(2), ...all("set_promise", { minutes: 30 })],
  "Do everything": [ferry, pier, riders(12), batch(3), popup("kilnhill"), popup("moonpier"), popup("saltgate"), popup("reedside"), move("kilnhill", 8), ...all("set_promise", { minutes: 36 }), ...all("set_fee", { coins: 7 }), ...all("text_customers", { minutes: 15 })],
};

const cities = Number(process.argv[2] ?? 6), dreams = Number(process.argv[3] ?? 4);
const since = (a: Stats, b: Stats) => ({
  onTime: b.onTime - a.onTime, done: b.done - a.done, late: b.late - a.late, lost: b.lost - a.lost, angry: b.angry - a.angry, cash: b.cash - a.cash,
});
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const load = (a: CityState, b: CityState) => (100 * (b.city.tally.busy - a.city.tally.busy)) / (b.city.tally.shift - a.city.tally.shift);

type Row = { line: string; slowest: number };

function liveOut(name: string): Row {
  let slowest = 0;
  const rows = Array.from({ length: cities }, (_, c) => run(newCity(17 + c), { until: ASK_AT, seed: 17 + c }).state).flatMap((start, c) => {
    const decided = MIXES[name]!.reduce((s, [lever, args]) => pullLever(s, lever, args).state, start);
    return Array.from({ length: dreams }, (_, d) => {
      const t0 = performance.now();
      const out = run(decided, { until: END, seed: 1000 + c * 50 + d, trace: true });
      slowest = Math.max(slowest, performance.now() - t0);
      const n = since(stats(start), out.stats);
      return { ...n, pct: onTimePct(n), load: load(start, out.state), evening: onTimePct(out.stats) };
    });
  });
  const col = (k: keyof (typeof rows)[number]) => Math.round(mean(rows.map((r) => r[k])));
  return { line: `| ${name} | ${(["pct", "done", "late", "lost", "angry", "cash", "load", "evening"] as const).map(col).join(" | ")} |`, slowest };
}

if (isMainThread) {
  // Four threads, each taking the next mix. The seeds are fixed, so the split never changes a number.
  const names = Object.keys(MIXES), rows: Row[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, () => new Promise<void>((done, fail) => {
    const worker = new Worker(new URL(import.meta.url), { argv: process.argv.slice(2), workerData: "sweep" });
    let mine = -1;
    const more = () => { if (next < names.length) worker.postMessage(names[(mine = next++)]); else void worker.terminate().then(() => done()); };
    worker.on("message", (row: Row) => { rows[mine] = row; more(); });
    worker.on("error", fail);
    more();
  })));
  console.log(`Asked at minute ${ASK_AT}, lived to ${END}. ${cities} cities, ${dreams} dreams each. All columns but the last are for the rest of the night.\n`);
  console.log("| Mix | On time % | Fed | Late | Lost | Angry | Coins | Rider load % | Whole evening % |\n|---|---|---|---|---|---|---|---|---|");
  for (const row of rows) console.log(row.line);
  console.log(`\nSlowest run: ${Math.max(...rows.map((r) => r.slowest)).toFixed(0)} ms`);
} else if (workerData === "sweep") parentPort!.on("message", (name: string) => parentPort!.postMessage(liveOut(name)));
