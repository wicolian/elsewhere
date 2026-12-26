// How well the rules read a day on which you are late, or can't be somewhere: node scripts/late.ts [bad | new | last [write]]
// "bad" shows every day of the first list with a mistake in it. "new" and "last" count twenty days each that nobody had tuned
// on when they were counted, and "write" puts their first counts in the docs.
import { writeFileSync } from "node:fs";
import { LATE, LATE_LAST, LATE_NEW } from "../made-up/typed/late.ts";
import { scoreLate } from "../made-up/typed/late-score.ts";

const which = process.argv[2];
const list = which === "new" ? LATE_NEW : which === "last" ? LATE_LAST : LATE;
const all = list.map((late) => ({ late, ...scoreLate(late) }));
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

/**
 * What came of each twenty the one time that they were new. The first time that days are read is the only time that counts, and
 * they have taught the rules something since, so these stand here and are never counted again.
 */
const FIRST_TWENTY = { right: 13, asked: 3, wrong: 4, falselyWell: 0 },
  NEXT_TWENTY = { right: 11, asked: 5, wrong: 4, falselyWell: 0 };
if (process.argv[3] === "write") {
  const row = (says: string, of: keyof typeof FIRST_TWENTY) => [
    says,
    `${FIRST_TWENTY[of]} of 20`,
    `${NEXT_TWENTY[of]} of 20`,
  ];
  const result = {
    title: "Does it know where you can't be?",
    says: [
      '"I will be two hours late", "I can\'t get to the office before 12": forty days with a trouble like that, typed the way people type on a phone. What each one means was written down before the reader saw any of them. It had learned from another forty.',
      "A day is right when every stop is there, the stops that can't happen are red and no others, and not one of the eight plans has you at a place before you can be there, or after you have to be gone. After the first twenty we mended what it had missed, and then it read the next twenty. These are the first counts. The days have taught it something since, so if you run it now it reads more of them right. We wrote the days and the rules, so expect a little less from yours.",
    ],
    command: "pnpm --filter day-rules late last",
    columns: ["What came of it", "First twenty", "Next twenty"],
    rows: [
      row("Read right", "right"),
      row("Not sure, and it asked", "asked"),
      row("Read wrong", "wrong"),
      row("Said all is well when it was not", "falselyWell"),
    ],
  };
  writeFileSync(new URL("../results/5-late.json", import.meta.url), `${JSON.stringify(result, null, 2)}\n`);
}
