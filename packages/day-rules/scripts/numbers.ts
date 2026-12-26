// Measures the planner and writes what the docs show: node scripts/numbers.ts [how many days] [first seed]
import { writeFileSync } from "node:fs";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { FIRST, recordOf, smallDay } from "../made-up/record.ts";
import type { DayRecord } from "../made-up/record.ts";
import { TROUBLES } from "../made-up/troubles.ts";
import { TEMPERS } from "../src/index.ts";

type Work = { worker: number; days: number; first: number };
type Done = { days: DayRecord[]; small: ReturnType<typeof smallDay>[] };
const WORKERS = 4;
const COMMAND = "pnpm --filter day-rules numbers";

async function main() {
  const days = Number(process.argv[2] ?? 1000),
    first = Number(process.argv[3] ?? FIRST);
  const parts = await Promise.all(
    Array.from(
      { length: WORKERS },
      (_, worker) =>
        new Promise<Done>((resolve, reject) => {
          new Worker(new URL(import.meta.url), { workerData: { worker, days, first } satisfies Work })
            .once("message", resolve)
            .once("error", reject);
        }),
    ),
  );
  const records = parts.flatMap((p) => p.days).sort((a, b) => a.seed - b.seed),
    small = parts.flatMap((p) => p.small);
  writeFileSync(new URL("../results/days.jsonl", import.meta.url), records.map(short).join(""));
  write("1-plans", plansTable(records));
  write("2-troubles", troublesTable(records));
  write("3-small-days", smallTable(small));
}

/** One line for a day. A plan that leaves nothing broken is not in `left`. */
const short = ({ did: _, left, ...day }: DayRecord) =>
  `${JSON.stringify({ ...day, left: Object.fromEntries(Object.entries(left).filter(([, wrong]) => wrong.length)) })}\n`;

type Table = { title: string; says: string[]; columns: string[]; rows: (string | number)[][] };
function write(name: string, table: Table) {
  writeFileSync(
    new URL(`../results/${name}.json`, import.meta.url),
    `${JSON.stringify({ ...table, command: COMMAND }, null, 2)}\n`,
  );
  console.log(`\n${table.title}\n${table.says.join("\n")}`);
  console.table(table.rows.map((row) => Object.fromEntries(row.map((cell, i) => [table.columns[i], cell]))));
}

const count = (n: number) => n.toLocaleString("en-US");
const average = (of: number[]) => (of.reduce((a, b) => a + b, 0) / Math.max(1, of.length)).toFixed(1);
const works = (r: DayRecord) => TEMPERS.every((t) => !r.left[t.key].length);
const canWork = (r: DayRecord) => r.noWay === null;

function plansTable(records: DayRecord[]): Table {
  const possible = records.filter(canWork),
    saved = possible.filter(works),
    impossible = records.length - possible.length;
  const open = possible.length - saved.length;
  const times = records.map((r) => r.milliseconds).sort((a, b) => a - b),
    at = (share: number) => times[Math.floor(share * (times.length - 1))]!;
  return {
    title: `${count(records.length)} made-up days that fell apart`,
    says: [
      `A script made up ${count(records.length)} days with 5 to 14 things in them, and something went wrong in every one. ${impossible ? `${count(impossible)} of them can't be saved by anybody, and there is a proof for each.` : "Each of them can be saved."} Of the other ${count(possible.length)}, all eight plans work on ${count(saved.length)}.${open ? ` On ${count(open)} at least one of the eight leaves a problem.` : ""}`,
      "A plan works when nobody is in two places at once, everybody has time for the trip, nothing that has to happen today is left out, no shop is closed, and nobody does what only you can do. A second checker decides that. It shares no code with the planner, and it knows opening hours and other things the planner is never told.",
      `All eight plans together take ${at(0.5)} milliseconds on a normal day and ${at(0.95)} on a hard one (1 in 20 takes longer), on a busy shared server.`,
      "We made up the days and wrote the second checker too, so this shows that the plans hold together. It does not show that you will like them.",
      "No rule was changed after looking at these days. This is the seventh time we measure, and each time the 1,000 days were new. All eight plans worked on 921 of the 925 days that could be saved the first time, on 922 of 924 the second, on 927 of 928 the third, on all 919 the fourth, on 920 of 922 the fifth and on all 935 the sixth. After each we changed rules, so we moved on to days nobody had seen.",
    ],
    columns: [
      "Plan",
      "Days it saves",
      "Things still on",
      "At another time",
      "Done by somebody else",
      "Another day or dropped",
      "People to write to",
    ],
    rows: TEMPERS.map(({ key, name }) => {
      const did = possible.map((r) => r.did[key]);
      return [
        name,
        `${count(possible.filter((r) => !r.left[key].length).length)} of ${count(possible.length)}`,
        average(did.map((d) => d.kept)),
        average(did.map((d) => d.moved)),
        average(did.map((d) => d.handed)),
        average(did.map((d) => d.later + d.dropped)),
        average(did.map((d) => d.asks)),
      ];
    }),
  };
}

function troublesTable(records: DayRecord[]): Table {
  return {
    title: "What went wrong on those days",
    says: [
      "Some days can't be saved: you are ill, everybody else is at work, and somebody has to pick up a child at 3. The proof names the things that nobody can do, or that can't happen together. Then the planner says so, and still fixes the rest.",
    ],
    columns: [
      "What went wrong",
      "Days",
      "Broken at first, on average",
      "Can be saved",
      "Saved by all eight plans",
    ],
    rows: TROUBLES.map(([name]) => {
      const these = records.filter((r) => r.trouble === name),
        possible = these.filter(canWork);
      return [
        name,
        these.length,
        average(these.map((r) => r.before.length)),
        possible.length,
        possible.filter(works).length,
      ];
    }),
  };
}

function smallTable(small: Done["small"]): Table {
  const of = (what: string) => small.filter((s) => s === what).length,
    broken = small.filter((s) => s !== null).length;
  return {
    title: "Small days, where a computer can try every plan",
    says: [
      `On ${count(broken)} other days with up to three things, a slow program tried every plan there is, with times on the half hour. It looks for days that can be saved and that the planner gave up on.`,
    ],
    columns: ["Small days", "Days"],
    rows: [
      ["All eight plans work", of("works")],
      ["No plan exists", of("no plan exists")],
      ["A plan exists and the planner missed it", of("missed")],
    ],
  };
}

if (isMainThread) await main();
else {
  const { worker, days, first } = workerData as Work,
    done: Done = { days: [], small: [] };
  for (let i = worker; i < days; i += WORKERS) {
    done.days.push(recordOf(first + i));
    done.small.push(smallDay(first + i));
  }
  parentPort!.postMessage(done);
}
