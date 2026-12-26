// Judges answers to scripts/questions.ts by the same referee as our own plans: node scripts/judge.ts answers.jsonl ["Name of the model"]
// With a name it also writes the table for the docs, so give one only when the answers are real. Those we have are in made-up/answers.
import { readFileSync, writeFileSync } from "node:fs";
import { madeUp } from "../made-up/day.ts";
import { answered, judge } from "../made-up/question.ts";
import { referee } from "../made-up/referee.ts";
import { type Day, measure, plan, TEMPERS } from "../src/index.ts";
import { slowProblems } from "../test/slow.ts";

const [file, name] = process.argv.slice(2);
if (!file)
  throw new Error('Say which file has the answers: node scripts/judge.ts answers.jsonl "Name of the model"');
const model = name ?? "The model";
const answers = readFileSync(file, "utf8")
  .split("\n")
  .filter(Boolean)
  .map((line) => JSON.parse(line) as { seed: number; answer: string });

/** How much of a day is still on, and how many people have to be written to. */
const size = (before: Day, after: Day) => {
  const { kept, asks } = measure(before, after);
  return [kept, asks.length];
};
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
    size: size(made.day, day),
    ours: TEMPERS.map((t) => {
      const after = plan(made.day, t.key).day;
      return { name: t.name, works: !referee(made, after).length, size: size(made.day, after) };
    }),
  };
});
for (const { seed, verdict, wrong } of judged)
  console.log(`${seed} ${verdict}${wrong.length ? `: ${wrong.join("; ")}` : ""}`);

const row = (name: string, days: { works: boolean; size: number[] }[]) => [
  name,
  `${days.filter((d) => d.works).length} of ${days.length}`,
  ...[0, 1].map((at) => (days.reduce((sum, d) => sum + d.size[at]!, 0) / days.length).toFixed(1)),
];
const works = judged.filter((j) => j.verdict === "works").length;
const why = (
  [
    ["breaks", "somebody is in two places at once, late or not there"],
    ["odd", "a shop is closed, the wrong person does it or a fixed time moved"],
    ["incomplete", "something is missing or can't be read"],
  ] as const
)
  .map(([verdict, says]) => [judged.filter((j) => j.verdict === verdict).length, says] as const)
  .filter(([many]) => many)
  .map(([many, says]) => `On ${many}, ${says}.`);
const table = {
  title: "Can a chat with an AI do this too?",
  says: [
    `${works === judged.length ? "Yes, a strong one can." : `Not always. It made a plan that works on ${works} of ${judged.length} days.`} We gave ${model} ${judged.length} days that can be saved from our third 1,000, as plain text, twenty in one go. It had time to think, one try each, and no tools. The same second checker judged its plans and ours.`,
    ...why,
    "The text spelled out every rule and where everybody is, which you would have to type yourself. You would get one plan, and you would write the messages. Here you get eight, you can walk into each of them and change it, and the messages go out once you pick one.",
  ],
  command: "pnpm --filter day-rules judge made-up/answers/claude-opus-5.6.jsonl",
  columns: ["Plan", "Days it saves", "Things still on", "People to write to"],
  rows: [
    row(
      `${model}, one plan`,
      judged.map((j) => ({ works: j.verdict === "works", size: j.size })),
    ),
    ...TEMPERS.map((t, i) =>
      row(
        t.name,
        judged.map((j) => j.ours[i]!),
      ),
    ),
  ],
};
if (name)
  writeFileSync(new URL("../results/4-chat.json", import.meta.url), `${JSON.stringify(table, null, 2)}\n`);
console.table(table.rows);
