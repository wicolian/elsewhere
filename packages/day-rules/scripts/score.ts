// node scripts/score.ts [tune]: how well the rule reader does on the sixty inputs. With "tune" it also says what went wrong, but only
// for the inputs it may be improved on.
import { read } from "../src/index.ts";
import { dayOf, nowOf, SAID, score } from "../test/said/score.ts";

const tuning = process.argv[2] === "tune";
const count = { tune: { right: 0, partly: 0, wrong: 0 }, held: { right: 0, partly: 0, wrong: 0 } };
for (const said of SAID) {
  const { verdict, misses } = score(said, read(said.text, { minute: nowOf(said), day: dayOf(said) }));
  count[said.tune ? "tune" : "held"][verdict]++;
  if (tuning && said.tune && verdict !== "right")
    console.log(`${verdict}: ${JSON.stringify(said.text)}\n  ${misses.join("\n  ")}`);
}
const line = (name: string, { right, partly, wrong }: { right: number; partly: number; wrong: number }) =>
  console.log(
    `${name.padEnd(28)} ${right} right, ${partly} partly, ${wrong} wrong of ${right + partly + wrong}`,
  );
line("Improved while looking at", count.tune);
line("Only counted", count.held);
line("All", {
  right: count.tune.right + count.held.right,
  partly: count.tune.partly + count.held.partly,
  wrong: count.tune.wrong + count.held.wrong,
});
