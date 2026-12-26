// How well a deployment reads whole days with their trouble: node scripts/typed.ts URL [tune|held|fresh|last] [out.json] [filter]
// Goes through the same doors as the site, and only counts what somebody would see. The days that are held back are only counted.
import { writeFileSync } from "node:fs";
import { ConvexHttpClient } from "convex/browser";
import { problems } from "../../../packages/day-rules/src/index.ts";
import { TYPED } from "../../../packages/day-rules/made-up/typed/days.ts";
import type { TypedDay } from "../../../packages/day-rules/made-up/typed/days.ts";
import { FRESH, LAST } from "../../../packages/day-rules/made-up/typed/fresh.ts";
import { HELD } from "../../../packages/day-rules/made-up/typed/held.ts";
import { scoreOf } from "../../../packages/day-rules/made-up/typed/score.ts";
import type { Seen } from "../../../packages/day-rules/made-up/typed/score.ts";
import { api } from "../convex/_generated/api.js";
import type { Id } from "../convex/_generated/dataModel";

const [url = "", which = "tune", out = "", only = ""] = process.argv.slice(2);
const AT_ONCE = 8,
  LONGEST_MS = 40_000,
  LOOK_MS = 150;
const client = new ConvexHttpClient(url);

type Run = Seen & { ms: number };
async function run({ text, trouble, now = "7:00" }: TypedDay): Promise<Run> {
  const visitor = `typed-days-${crypto.randomUUID()}`,
    [hour, minute] = now.split(":").map(Number);
  const midnight = Date.now() - (hour! * 60 + minute!) * 60_000;
  const day = await client.mutation(api.days.start, { visitor, midnight });
  const says: string[] = [];
  let ms = 0;
  for (const [i, words] of [text, trouble].entries()) {
    if (words === undefined) continue;
    const began = Date.now();
    await client.mutation(i ? api.shocks.tell : api.words.read.intoDay, { day, visitor, text: words });
    const seen = await whenRead(day, visitor);
    ms = Math.max(ms, Date.now() - began);
    says.push(...seen.unsure, ...seen.questions.map(({ about, says: asks }) => `${asks} (${about})`));
  }
  const last = await client.query(api.days.view, { day, visitor });
  await client.mutation(api.days.forget, { day, visitor });
  return { day: last.day, says, saysItWorks: claims(last), ms };
}

type Last = { day: Seen["day"]; unsure: string[]; questions: unknown[] };
/** The screen says that a day works when there is no problem in it, and nothing left that we did not understand or have to ask. */
const claims = ({ day, unsure, questions }: Last) =>
  !problems(day).length && !unsure.length && !questions.length;

async function whenRead(day: Id<"days">, visitor: string) {
  for (const began = Date.now(); Date.now() - began < LONGEST_MS;) {
    const seen = await client.query(api.days.view, { day, visitor });
    if (!seen.reading) return seen;
    await new Promise((soon) => setTimeout(soon, LOOK_MS));
  }
  throw new Error("Nobody ever read it");
}

const days = ({ held: HELD, fresh: FRESH, last: LAST }[which] ?? TYPED).filter(({ id }) => id.includes(only)),
  results: { id: string; run: Run; score: ReturnType<typeof scoreOf> }[] = [];
const queue = [...days];
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    for (let typed = queue.shift(); typed; typed = queue.shift()) {
      try {
        const seen = await run(typed);
        results.push({ id: typed.id, run: seen, score: scoreOf(typed, seen) });
      } catch (error) {
        console.log(`${typed.id}: ${error instanceof Error ? error.message.slice(0, 200) : "failed"}`);
      }
    }
  }),
);

if (!["held", "fresh", "last"].includes(which))
  for (const { id, score, run } of results)
    if (score.wrong.length + score.asked.length + score.invented.length || score.falselyWell)
      console.log(
        `${id} (${run.ms} ms)${score.falselyWell ? " SAYS IT WORKS" : ""}\n` +
          (["wrong", "asked", "invented"] as const)
            .filter((what) => score[what].length)
            .map((what) => `   ${what}: ${score[what].join("; ")}\n`)
            .join("") +
          (run.says.length ? `   says: ${run.says.join(" ")}` : ""),
      );
const sum = (of: (one: (typeof results)[number]) => number) => results.reduce((n, one) => n + of(one), 0),
  right = sum(({ score }) => score.right),
  asked = sum(({ score }) => score.asked.length),
  wrong = sum(({ score }) => score.wrong.length),
  times = results.map(({ run }) => run.ms).sort((a, b) => a - b);
console.log({
  days: `${results.length} of ${days.length}`,
  allRight: results.filter(
    ({ score }) => !score.wrong.length && !score.asked.length && !score.invented.length,
  ).length,
  facts: right + asked + wrong,
  ...{ right, asked, wrong },
  invented: sum(({ score }) => score.invented.length),
  saysItWorksAndItDoesNot: results.filter(({ score }) => score.falselyWell).length,
  seconds: {
    middle: (times[Math.floor(times.length / 2)] ?? 0) / 1000,
    slowest: (times.at(-1) ?? 0) / 1000,
  },
});
if (out) writeFileSync(out, JSON.stringify(results, null, 1));
process.exit(0);
