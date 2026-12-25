// The whole story on a real Convex, with the time every step takes and what it moves through the database.
//   npx convex dev is running, then: node scripts/story.ts [how many people do this at once]
import { api } from "../convex/_generated/api.js";
import { client, meter, until, wait } from "./live.ts";
import type { Id } from "../convex/_generated/dataModel.js";

const people = Number(process.argv[2] ?? 1);
const used = meter();
await wait(600);
const began = Date.now();
await Promise.all(Array.from({ length: people }, (_, i) => story(i)));

async function story(who: number) {
  const visitor = crypto.randomUUID();
  const say = (text: string) =>
    console.log(
      `${people > 1 ? `[${who + 1}] ` : ""}${((Date.now() - began) / 1000).toFixed(1).padStart(5)} s  ${text}`,
    );
  const day = await timed("a fresh day", () =>
    client.mutation(api.days.start, { visitor, sample: "parent" }),
  );
  const mine = { day, visitor };
  const seen = () => client.query(api.days.view, mine);
  say(`It is minute ${(await seen()).day.minute}. ${(await seen()).day.things.length} things to do.`);
  say(`"${await timed("a shock", () => client.mutation(api.shocks.sample, { ...mine, shock: "fever" }))}"`);

  let plans = await eight();
  const best = plans.agents.find(({ rank }) => rank === 1)!;
  const { letters } = await client.query(api.ask.review, { world: best.world, visitor });
  for (const { name, text } of letters) say(`  held for ${name}: ${text}`);
  await timed(`keep ${best.name}`, () => client.mutation(api.ask.keep, { world: best.world, visitor }));

  const isAnswered = ({ letters }: Awaited<ReturnType<typeof seen>>) =>
    letters.length > 0 && letters.every(({ asks, state }) => state !== "held" && !(asks && state === "sent"));
  const after = await timed("everybody answered", () => until(api.days.view, mine, isAnswered));
  for (const { to, state, note } of after.letters) say(`  ${to}: ${state}${note ? ` (${note})` : ""}`);
  if (after.letters.some(({ state }) => state === "no")) {
    plans = await eight();
    await timed(`keep ${plans.agents.find(({ rank }) => rank === 1)!.name}`, () =>
      client.mutation(api.ask.keep, { world: plans.agents.find(({ rank }) => rank === 1)!.world, visitor }),
    );
    await timed("everybody answered", () => until(api.days.view, mine, isAnswered));
  }
  await client.mutation(api.days.forget, mine);

  async function eight() {
    const start = Date.now();
    const ask: Id<"asks"> = await client.mutation(api.ask.start, mine);
    const since = () => `${((Date.now() - start) / 1000).toFixed(1)} s`;
    await until(api.ask.view, { ask, visitor }, ({ agents }) => agents.some((one) => one.changes.length > 0));
    say(`first change after ${since()}`);
    const done = await until(api.ask.view, { ask, visitor }, ({ state }) => state === "ready");
    say(`all eight after ${since()}`);
    for (const one of [...done.agents].sort((a, b) => (a.rank ?? 9) - (b.rank ?? 9)))
      say(
        `  ${one.rank}. ${one.name} [${one.mode}${one.fixedByRules ? ", fixed by rules" : ""}] ${one.problems.length} problems: ${one.changes.map(({ says }) => says).join(" ")}`,
      );
    return done;
  }
  async function timed<T>(what: string, doing: () => Promise<T>): Promise<T> {
    const start = Date.now();
    const result = await doing();
    say(`${what} (${Date.now() - start} ms)`);
    return result;
  }
}

await wait(1_500);
const table = [...used.take()].sort(([, a], [, b]) => b.read + b.written - a.read - a.written);
const total = table.reduce((sum, [, one]) => sum + one.read + one.written, 0);
console.log(
  `\n${(total / 1e6).toFixed(2)} MB through the database, ${table.reduce((n, [, one]) => n + one.errors, 0)} errors, ${table.reduce((n, [, one]) => n + one.retries, 0)} retries`,
);
for (const [name, one] of table.slice(0, 12))
  console.log(
    `${String(one.calls).padStart(5)}  ${(one.read / 1e3).toFixed(0).padStart(6)} kB read ${(one.written / 1e3).toFixed(0).padStart(6)} kB written ${one.slowest.toFixed(0).padStart(5)} ms  ${one.errors ? `${one.errors} errors ` : ""}${name}`,
  );
await used.stop().catch(() => {});
await client.close();
process.exit(0);
