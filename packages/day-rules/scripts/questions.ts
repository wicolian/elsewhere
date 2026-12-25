// The made-up days as plain text, one JSON line each, to ask a language model: node scripts/questions.ts [how many] [first seed]
// Only days that can be saved. Put every answer in a file as {"seed": 1, "answer": "..."}, one per line, and give it to scripts/judge.ts.
import { madeUp } from "../made-up/day.ts";
import { noWay } from "../made-up/no-way.ts";
import { question } from "../made-up/question.ts";
import { FIRST } from "../made-up/record.ts";

const [many = 100, first = FIRST] = process.argv.slice(2).map(Number);
for (let seed = first, found = 0; found < many; seed++) {
  const made = madeUp(seed);
  if (noWay(made)) continue;
  console.log(JSON.stringify({ seed, question: question(made) }));
  found++;
}
