// Records what a model does on the sample days, for when there is no model to ask. The model reads the words a live agent
// reads (`convex/brief.ts`), pulls the same levers, hears the same answers and gets as many turns. It is told one planner
// and one day at a time, and nothing of what the other seven did.
//
//   node scripts/record.ts levers                                        the ten levers, as a model gets them
//   node scripts/record.ts read  <planner> <sample> <what went wrong>    what this agent is told first
//   node scripts/record.ts pull  <planner> <sample> <what went wrong> '[{"name":"drop","args":{"thing":"swim"}}]'
//   node scripts/record.ts write "<model>" <date>                        all finished runs, into convex/recordings.ts
//
// The runs are kept in the folder RUNS, one file for each.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { applyShock, LeverError, LEVERS, problems, pull, SAMPLES, TEMPERS } from "day-rules";
import { format } from "prettier";
import { toJSONSchema } from "zod";
import { instructions, tellDay, tellPulled } from "../convex/brief.ts";

const TURNS = 4; // ROUNDS in convex/limits.ts
type Pull = { name: string; args: Record<string, unknown> };
type Run = { turns: number; pulls: Pull[]; works: boolean };

const folder = process.env.RUNS;
if (!folder) throw new Error("Say in RUNS where the runs are kept.");
mkdirSync(folder, { recursive: true });
const [what, ...rest] = process.argv.slice(2);

if (what === "levers")
  for (const { name, says, args } of LEVERS) console.log(name, says, JSON.stringify(toJSONSchema(args)));
else if (what === "write") await write(rest[0]!, rest[1]!);
else {
  const [planner, sample, shock, pulls] = rest;
  const temper = TEMPERS.find(({ key }) => key === planner),
    of = SAMPLES.find(({ key }) => key === sample),
    trouble = of?.shocks.find(({ key }) => key === shock);
  if (!temper || !of || !trouble) throw new Error("There is no such planner, sample or trouble.");
  const file = join(folder, `${sample}.${shock}.${planner}.json`);
  const run: Run = existsSync(file)
    ? JSON.parse(readFileSync(file, "utf8"))
    : { turns: 0, pulls: [], works: false };
  const before = applyShock(of.day, trouble);
  let day = before;
  for (const { name, args } of run.pulls) day = pull(day, name, args).day;

  if (what === "read") console.log(`${instructions(temper.brief, TURNS)}\n\n---\n\n${tellDay(day)}`);
  else if (run.works) console.log("This day works already. Go on to the next.");
  else if (run.turns >= TURNS) console.log("No turns left. Go on to the next.");
  else {
    const says: string[] = [];
    for (const one of JSON.parse(pulls!) as Pull[]) {
      try {
        const done = pull(day, one.name, one.args);
        day = done.day;
        run.pulls.push(one);
        says.push(done.says);
      } catch (error) {
        if (!(error instanceof LeverError)) throw error;
        says.push(error.message);
      }
    }
    run.turns++;
    const left = problems(day, before).map((one) => one.says);
    run.works = run.pulls.length > 0 && left.length === 0;
    writeFileSync(file, JSON.stringify(run));
    console.log(tellPulled(says, run.pulls.length ? left : null).join("\n"));
  }
}

/** A plan the model did not finish is not in here. The rules make that one, and the page says so. */
async function write(model: string, on: string) {
  const all = SAMPLES.flatMap(({ key: sample, shocks }) =>
    shocks.map(({ key: shock }) => ({
      ...{ sample, shock, model, on },
      pulls: Object.fromEntries(
        TEMPERS.flatMap(({ key }) => {
          const file = join(folder!, `${sample}.${shock}.${key}.json`);
          const run: Run | null = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
          return run?.works ? [[key, run.pulls]] : [];
        }),
      ),
    })),
  ).filter(({ pulls }) => Object.keys(pulls).length);
  const home = new URL("../convex/recordings.ts", import.meta.url);
  const start = readFileSync(home, "utf8").split("export const RECORDINGS")[0];
  const code = `${start}export const RECORDINGS: Recording[] = ${JSON.stringify(all)};\n`;
  writeFileSync(home, await format(code, { parser: "typescript", printWidth: 110 }));
  console.log(`${readdirSync(folder!).length} runs, ${all.length} days`);
}
