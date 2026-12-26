// How well the rules read a day on which you are late, or can't be somewhere: node scripts/late.ts [bad | new [write]]
// "bad" shows every day of the first list with a mistake in it. "new" counts the second list, and "write" keeps that for the docs.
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

// The first time these were read is the only time that counts, so nothing here is written over by a later run.
if (which === "new" && process.argv[3] === "write") {
  const row = (says: string, n: number) => [says, `${n} of ${all.length}`];
  const result = {
    title: "Does it know where you can't be?",
    says: [
      `"I will be two hours late", "I can't get to the office before 12": ${all.length} days with a trouble like that, typed the way people type on a phone. What each one means was written down before the reader saw any of them, and it had learned from another forty.`,
      "A day is right when every stop is there, the stops that can't happen are red and no others, and not one of the eight plans has you at a place before you can be there, or after you have to be gone.",
    ],
    command: "pnpm --filter day-rules late new",
    columns: ["What came of it", "Days"],
    rows: [
      row("Read right", many("right")),
      row("Not sure, and it asked", many("asked")),
      row("Read wrong", many("wrong")),
      row("Said all is well when it was not", falselyWell),
    ],
  };
  writeFileSync(new URL("../results/5-late.json", import.meta.url), `${JSON.stringify(result, null, 2)}\n`);
}
