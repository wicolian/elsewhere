// Lets the three agents of the shop do their work on a deployment that has a model, and tells what came of it. Every job
// gets a shop of its own.
//
//   CONVEX_URL=... node scripts/record-shop.ts try <jobs>             says what they did, and what our checks say about it
//   CONVEX_URL=... node scripts/record-shop.ts write "<model>" <date>  one run of each sentence, into convex/shop/recorded.ts
//
// The runs that `try` made are written to the file RUNS, if it is set.
import { readFileSync, writeFileSync } from "node:fs";
import { ConvexHttpClient } from "convex/browser";
import { format } from "prettier";
import { api } from "../convex/_generated/api.js";
import { READY } from "../convex/shop/job.ts";

const server = new ConvexHttpClient(process.env.CONVEX_URL ?? "http://127.0.0.1:3440");
const [what, ...rest] = process.argv.slice(2);

/** One sentence, in a new shop. */
async function job(says: string) {
  const visitor = crypto.randomUUID().replaceAll("-", "");
  await server.mutation(api.shop.visits.open, { visitor });
  await server.mutation(api.shop.runs.start, { visitor, says });
  const start = Date.now();
  for (;;) {
    await new Promise((soon) => setTimeout(soon, 500));
    const seen = (await server.query(api.shop.runs.now, { visitor }))!;
    if (seen.agents.some(({ state }) => state === "working")) continue;
    const agents = await Promise.all(
      seen.agents.map(async (agent) => ({
        ...agent,
        look: (await server.query(api.shop.look.look, { visitor, world: agent.world }))!,
      })),
    );
    await server.mutation(api.shop.runs.throwAway, { visitor });
    return { says, seconds: (Date.now() - start) / 1000, agents };
  }
}
type Job = Awaited<ReturnType<typeof job>>;

function tell({ says, seconds, agents }: Job) {
  console.log(`\n${says}   (${seconds.toFixed(1)} s)`);
  for (const { name, state, calls, said, spent, look } of agents) {
    console.log(
      `  ${name}: ${state}, ${calls.length} calls, ${(spent / 10_000).toFixed(3)} cents. "${said ?? ""}"`,
    );
    for (const { says, bad } of look.finds) console.log(`    ${bad ? "!" : " "} ${says}`);
  }
}

if (what === "try") {
  const jobs: Job[] = [];
  for (let i = 0; i < Number(rest[0] ?? 3); i += 2) {
    const pair = await Promise.all(
      [i, i + 1].slice(0, Number(rest[0] ?? 3) - i).map((n) => job(READY[n % READY.length]!)),
    );
    pair.forEach(tell);
    jobs.push(...pair);
  }
  if (process.env.RUNS) writeFileSync(process.env.RUNS, JSON.stringify(jobs, null, 1));
} else if (what === "write") {
  const [model, on] = rest;
  const all = [];
  for (const says of READY) {
    const done = await job(says);
    tell(done);
    const runs = done.agents.map(({ said, calls }) => ({
      said,
      calls: calls.map(({ tool, args }) => ({ tool, args })),
    }));
    all.push({ says, model, on, runs });
  }
  const home = new URL("../convex/shop/recorded.ts", import.meta.url);
  const start = readFileSync(home, "utf8").split("export const EARLIER")[0];
  const code = `${start}export const EARLIER: Earlier[] = ${JSON.stringify(all)};\n`;
  writeFileSync(home, await format(code, { parser: "typescript", printWidth: 110 }));
} else throw new Error("Say `try` or `write`.");
