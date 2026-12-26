// How well the rules read a day on which you are late, or can't be somewhere: node scripts/late.ts [bad | new]
// "bad" shows every day of the first list with a mistake in it. "new" counts the second list and writes what the docs show.
import { writeFileSync } from "node:fs";
import { LATE, LATE_NEW } from "../made-up/typed/late.ts";
import { scoreLate } from "../made-up/typed/late-score.ts";

const which = process.argv[2];
const all = (which === "new" ? LATE_NEW : LATE).map((late) => ({ late, ...scoreLate(late) }));
const many = (verdict: string) => all.filter((one) => one.verdict === verdict).length,
  falselyWell = all.filter((one) => one.falselyWell).length;
if (which === "bad")
  for (const { late, verdict, misses, falselyWell } of all)
    if (verdict !== "right")
      console.log(
        `\n${late.id}: ${verdict}${falselyWell ? ", SAYS ALL IS WELL" : ""}\n  ${late.text}\n${[...new Set(misses)].map((one) => `  XX ${one}`).join("\n")}`,
      );
console.log(
  `\n${all.length} days: ${many("right")} right, ${many("asked")} asked about, ${many("wrong")} wrong. All is well, and it is not: ${falselyWell}.`,
);
void writeFileSync;
