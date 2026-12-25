// Records what a model does on the sample days, for when there is no model to ask. The model reads the words a live agent
// reads (`convex/brief.ts`), pulls the same levers, hears the same answers and gets as many turns. It is told one planner
// and one day at a time, and nothing of what the other seven did. Only when its day is the same as another's does it get
// one more go and hear what the others came to, as in the app (`convex/compare.ts`).
//
//   node scripts/record.ts levers                                        the ten levers, as a model gets them
//   node scripts/record.ts read  <planner> <sample> <what went wrong>    what this agent is told first
//   node scripts/record.ts pull  <planner> <sample> <what went wrong> '[{"name":"drop","args":{"thing":"swim"}}]'
//   node scripts/record.ts again                                         sends back whoever has the same day as another
//   node scripts/record.ts write "<model>" <date>                        all finished runs, into convex/recordings.ts
//
// The runs are kept in the folder RUNS, one file for each.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { applyShock, changes, LeverError, LEVERS, problems, pull, SAMPLES, TEMPERS } from "day-rules";
import type { Day } from "day-rules";
import { format } from "prettier";
import { toJSONSchema } from "zod";
import { instructions, tellDay, tellOthers, tellPulled } from "../convex/brief.ts";
import { shapeOf } from "../convex/same.ts";

const TURNS = 4; // ROUNDS in convex/limits.ts
type Pull = { name: string; args: Record<string, unknown> };
type Run = { turns: number; pulls: Pull[]; works: boolean; again: boolean };

const folder = process.env.RUNS;
if (!folder) throw new Error("Say in RUNS where the runs are kept.");
mkdirSync(folder, { recursive: true });
const [what, ...rest] = process.argv.slice(2);

const TROUBLES = SAMPLES.flatMap(({ key: sample, day, shocks }) =>
  shocks.map((shock) => ({ sample, shock: shock.key, before: applyShock(day, shock) })),
);
type Trouble = (typeof TROUBLES)[number];

const fileOf = ({ sample, shock }: Trouble, planner: string) =>
  join(folder, `${sample}.${shock}.${planner}.json`);
function runOf(trouble: Trouble, planner: string): Run {
  const file = fileOf(trouble, planner);
  return {
    ...{ turns: 0, pulls: [], works: false, again: false },
    ...(existsSync(file) && JSON.parse(readFileSync(file, "utf8"))),
  };
}
const keep = (trouble: Trouble, planner: string, run: Run) =>
  writeFileSync(fileOf(trouble, planner), JSON.stringify(run));
const dayAfter = ({ before }: Trouble, { pulls }: Run): Day =>
  pulls.reduce((day, { name, args }) => pull(day, name, args).day, before);

if (what === "levers")
  for (const { name, says, args } of LEVERS) console.log(name, says, JSON.stringify(toJSONSchema(args)));
else if (what === "again") sendBack();
else if (what === "write") await write(rest[0]!, rest[1]!);
else {
  const [planner, sample, shock, pulls] = rest;
  const temper = TEMPERS.find(({ key }) => key === planner),
    trouble = TROUBLES.find((one) => one.sample === sample && one.shock === shock);
  if (!temper || !trouble) throw new Error("There is no such planner, sample or trouble.");
  const run = runOf(trouble, temper.key);

  if (what === "read")
    console.log(`${instructions(temper.brief, TURNS)}\n\n---\n\n${tellFirst(trouble, run)}`);
  else if (run.works) console.log("This day works already. Go on to the next.");
  else if (run.turns >= TURNS) console.log("No turns left. Go on to the next.");
  else {
    const said = takeTurn(trouble, run, JSON.parse(pulls!));
    keep(trouble, temper.key, run);
    console.log(said.join("\n"));
  }
}

function tellFirst(trouble: Trouble, run: Run): string {
  const day = tellDay(dayAfter(trouble, run));
  if (!run.again) return day;
  const others = TEMPERS.map(({ key }) => runOf(trouble, key)).filter(({ works, again }) => works && !again);
  const says = others.map((other) =>
    changes(trouble.before, dayAfter(trouble, other)).map((change) => change.says),
  );
  return `${day}\n\n${tellOthers(says)}`;
}

/** Pulls some levers in one go, as a live agent does, and writes down in `run` what came of it. */
function takeTurn(trouble: Trouble, run: Run, pulls: Pull[]): string[] {
  let day = dayAfter(trouble, run);
  const says = pulls.map((one) => {
    try {
      const done = pull(day, one.name, one.args);
      day = done.day;
      run.pulls.push(one);
      return done.says;
    } catch (error) {
      if (error instanceof LeverError) return error.message;
      throw error;
    }
  });
  run.turns++;
  const left = problems(day, trouble.before).map((one) => one.says);
  run.works = run.pulls.length > 0 && left.length === 0;
  return tellPulled(says, run.pulls.length ? left : null);
}

/** The first to come to a day keeps it. The others start over, once, and this says who they are. */
function sendBack() {
  for (const trouble of TROUBLES) {
    const taken = new Set<string>();
    for (const { key } of TEMPERS) {
      const run = runOf(trouble, key);
      if (!run.works) continue;
      const shape = shapeOf(dayAfter(trouble, run));
      if (taken.has(shape) && !run.again) {
        keep(trouble, key, { turns: 0, pulls: [], works: false, again: true });
        console.log(key, trouble.sample, trouble.shock);
      }
      taken.add(shape);
    }
  }
}

/** A plan the model did not finish is not in here. The rules make that one, and the page says so. */
async function write(model: string, on: string) {
  const all = TROUBLES.map((trouble) => {
    const runs = TEMPERS.map(({ key }) => [key, runOf(trouble, key)] as const);
    const pulls = Object.fromEntries(runs.flatMap(([key, run]) => (run.works ? [[key, run.pulls]] : [])));
    return { sample: trouble.sample, shock: trouble.shock, model, on, pulls };
  }).filter(({ pulls }) => Object.keys(pulls).length);
  const home = new URL("../convex/recordings.ts", import.meta.url);
  const start = readFileSync(home, "utf8").split("export const RECORDINGS")[0];
  const code = `${start}export const RECORDINGS: Recording[] = ${JSON.stringify(all)};\n`;
  writeFileSync(home, await format(code, { parser: "typescript", printWidth: 110 }));
  console.log(`${readdirSync(folder!).length} runs, ${all.length} days`);
}
