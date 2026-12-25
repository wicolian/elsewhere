// Judges answers to scripts/questions.ts by the same referee as our own plans: node scripts/judge.ts answers.jsonl ["Name of the model"]
// With a name it also writes the table for the docs, so give one only when the answers are real.
import { readFileSync, writeFileSync } from "node:fs";
import { madeUp } from "../made-up/day.ts";
import { answered, judge } from "../made-up/question.ts";
import { referee } from "../made-up/referee.ts";
import { plan, TEMPERS } from "../src/index.ts";
import { slowProblems } from "../test/slow.ts";

const [file, name] = process.argv.slice(2);
if (!file)
  throw new Error('Say which file has the answers: node scripts/judge.ts answers.jsonl "Name of the model"');
const model = name ?? "The model";
const answers = readFileSync(file, "utf8")
  .split("\n")
  .filter(Boolean)
  .map((line) => JSON.parse(line) as { seed: number; answer: string });

const judged = answers.map(({ seed, answer }) => {
  const made = madeUp(seed),
    wrong = judge(made, answer),
    { day, unread } = answered(made, answer);
  const verdict = !wrong.length
    ? "works"
    : unread.length || wrong.some((w) => w.endsWith("is missing"))
      ? "incomplete"
      : slowProblems(day).size
        ? "breaks"
        : "odd";
  return {
    seed,
    verdict,
    wrong,
    ours: TEMPERS.filter((t) => !referee(made, plan(made.day, t.key).day).length).length,
  };
});
for (const { seed, verdict, wrong } of judged)
  console.log(`${seed} ${verdict}${wrong.length ? `: ${wrong.join("; ")}` : ""}`);

const many = (verdict: string) => judged.filter((j) => j.verdict === verdict).length;
const table = {
  title: "The same days, and one plain chat answer",
  says: [
    `${model} got ${judged.length} of the made-up days that can be saved, as plain text with everything the planner knows, and one try each. The same second checker judged its plans and ours.`,
  ],
  command: "node scripts/judge.ts answers.jsonl",
  columns: ["Plans", "Days"],
  rows: [
    ["Our eight plans, all of them work", judged.filter((j) => j.ours === TEMPERS.length).length],
    [`${model}, the plan works`, many("works")],
    [`${model}, somebody is in two places at once, late, or not there`, many("breaks")],
    [`${model}, a closed shop, the wrong person or a fixed time moved`, many("odd")],
    [`${model}, something is missing or can't be read`, many("incomplete")],
  ],
};
if (name)
  writeFileSync(new URL("../results/4-chat.json", import.meta.url), `${JSON.stringify(table, null, 2)}\n`);
console.table(table.rows);
