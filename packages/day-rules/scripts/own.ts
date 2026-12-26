// How well the rules read a whole day of your own, and whether all eight plans for it are plans a person would use:
// node scripts/own.ts [first | new] [bad | all] [part of an id]
// "bad" shows every day with a mistake in it, and "all" shows every plan as well, for whoever wants to judge them by eye.
import { OWN, OWN_NEW } from "../made-up/typed/own.ts";
import type { OwnDay } from "../made-up/typed/own.ts";
import { scoreOwn } from "../made-up/typed/own-score.ts";

const [, , which = "first", show, only = ""] = process.argv;
const LISTS: Record<string, readonly OwnDay[]> = { first: OWN, new: OWN_NEW };
const all = LISTS[which]!.filter(({ id }) => id.includes(only)).map((own) => ({ own, ...scoreOwn(own) }));
for (const { own, misread, misplanned, says } of show ? all : [])
  if (show === "all" || misread.length || misplanned.length)
    console.log(
      `\n${own.id}: ${own.text}\n${[
        ...misread.map((one) => `  XX ${one}`),
        ...misplanned.map((one) => `  PP ${one}`),
        ...(show === "all" ? [`  good: ${own.good}`, ...says.map((one) => `     ${one}`)] : []),
      ].join("\n")}`,
    );
const count = (isGood: (one: (typeof all)[number]) => boolean) => all.filter(isGood).length;
console.log(
  `\n${all.length} days: ${count((one) => !one.misread.length)} read right, ${count((one) => !one.misplanned.length)} with eight good plans, ${count((one) => !one.misread.length && !one.misplanned.length)} both.`,
);
