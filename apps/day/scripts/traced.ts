// The same broken sample days again and again, so that two versions can be told apart: node scripts/traced.ts URL [out.json] [day/shock,...] [times]
// Goes through the same doors as the site. What it costs is real money: about a cent for each run of a day.
import { writeFileSync } from "node:fs";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api.js";

const [url = "", out = "", which = "parent/sick", times = "1"] = process.argv.slice(2);
const client = new ConvexHttpClient(url),
  soon = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function run(what: string) {
  const [sample, shock = "", words] = what.split("/"),
    visitor = `traced-${crypto.randomUUID()}`;
  const day = await client.mutation(api.days.start, { visitor, sample: sample! });
  if (words) {
    await client.mutation(api.shocks.tell, { day, visitor, text: words });
    while ((await client.query(api.days.view, { day, visitor })).reading) await soon(200);
  }
  if (shock) await client.mutation(api.shocks.sample, { day, visitor, shock });
  const ask = await client.mutation(api.ask.start, { day, visitor });
  let seen = await client.query(api.ask.view, { ask, visitor });
  for (const began = Date.now(); seen.state === "working" && Date.now() - began < 75_000;) {
    await soon(250);
    seen = await client.query(api.ask.view, { ask, visitor });
  }
  const ms = (seen.readyAt ?? Date.now()) - seen.startedAt;
  const agents = seen.agents.map((one) => ({
    key: one.key,
    state: one.state,
    byRules: one.fixedByRules,
    problems: one.problems.length,
    changes: one.changes.length,
    shape: one.shape,
    untrue: one.untrue,
    unkept: one.unkept,
    told: one.changes,
  }));
  return { what, ask, state: seen.state, ms, agents };
}

const AT_ONCE = +(process.env.AT_ONCE ?? 1),
  queue = Array.from({ length: +times }, () => which.split(",")).flat(),
  results: (Awaited<ReturnType<typeof run>> | { what: string; error: string })[] = [];
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    for (let one = queue.shift(); one; one = queue.shift())
      results.push(await run(one).catch((e) => ({ what: one!, error: String(e).slice(0, 300) })));
  }),
);
for (const one of results)
  if ("error" in one) console.log(one.what, one.error);
  else
    console.log(
      one.what.padEnd(22),
      one.state,
      `${(one.ms / 1000).toFixed(1)} s`.padStart(7),
      one.agents
        .map(
          (a) => `${a.key}:${a.problems ? "BROKEN" : a.changes}${a.byRules ? "r" : ""}${a.untrue ? "!" : ""}`,
        )
        .join(" "),
    );
if (out) writeFileSync(out, JSON.stringify(results, null, 1));
process.exit(0);
