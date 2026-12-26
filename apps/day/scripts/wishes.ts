// How well a deployment reads what people tell all eight plans: node scripts/wishes.ts URL [tune|held] [out.json] [filter]
// Each is told about a sample day with one of its troubles, through the same doors as the site. What is held back is only counted.
import { writeFileSync } from "node:fs";
import { ConvexHttpClient } from "convex/browser";
import type { Day, Wanted, Wish } from "../../../packages/day-rules/src/index.ts";
import { WISHES, WISHES_HELD } from "../../../packages/day-rules/made-up/typed/wishes.ts";
import type { TypedWish } from "../../../packages/day-rules/made-up/typed/wishes.ts";
import { api } from "../convex/_generated/api.js";
import type { Id } from "../convex/_generated/dataModel";

const [url = "", which = "tune", out = "", only = ""] = process.argv.slice(2);
const AT_ONCE = 8,
  LONGEST_MS = 40_000,
  LOOK_MS = 150;
const client = new ConvexHttpClient(url);

type Seen = { before: Day; after: Day; says: string[]; ms: number };
async function run({ on: [sample, shock], text }: TypedWish): Promise<Seen> {
  const visitor = `typed-wishes-${crypto.randomUUID()}`;
  const day = await client.mutation(api.days.start, { visitor, sample });
  await client.mutation(api.shocks.sample, { day, visitor, shock });
  const { day: before } = await client.query(api.days.view, { day, visitor });
  const began = Date.now();
  await client.mutation(api.shocks.tell, { day, visitor, text });
  const { day: after, unsure, questions } = await whenRead(day, visitor);
  const ms = Date.now() - began;
  await client.mutation(api.days.forget, { day, visitor });
  return { before, after, says: [...unsure, ...questions.map(({ says }) => says)], ms };
}

async function whenRead(day: Id<"days">, visitor: string) {
  for (const began = Date.now(); Date.now() - began < LONGEST_MS;) {
    const seen = await client.query(api.days.view, { day, visitor });
    if (!seen.reading) return seen;
    await new Promise((soon) => setTimeout(soon, LOOK_MS));
  }
  throw new Error("Nobody ever read it");
}

/** The way `wishes.ts` writes it down. */
function short(wish: Wanted): string {
  const time = (at: number) => `${Math.floor(at / 60)}:${String(at % 60).padStart(2, "0")}`;
  switch (wish.kind) {
    case "spare":
      return `not ${wish.who}`;
    case "wait":
      return `wait ${wish.thing}`;
    case "home":
      return `home ${time(wish.from)}`;
    case "free":
      return `free ${time(wish.from)}${wish.until >= 24 * 60 ? "" : `-${time(wish.until)}`}`;
    case "drive":
      return "no driving";
    case "keep":
      return `keep ${wish.thing}${wish.what.length === 4 ? "" : ` ${wish.what[0]}`}`;
  }
}

type Score = { right: number; missed: string[]; extra: string[]; news: string | null; silent: boolean };
function scoreOf({ wants, asks, happens }: TypedWish, { before, after, says }: Seen): Score {
  const all = (after.wishes ?? []).map((one: Wish) => short(one));
  const bare = ({ people, things, blocks, travel }: Day) => JSON.stringify([people, things, blocks, travel]);
  const isChanged = bare(before) !== bare(after);
  return {
    right: wants.filter((one) => all.includes(one)).length,
    missed: wants.filter((one) => !all.includes(one)),
    extra: all.filter((one) => !wants.includes(one)),
    news: isChanged === !!happens ? null : isChanged ? "changed the day" : "did not hear the news",
    silent: !!asks && !says.length,
  };
}

const all = (which === "held" ? WISHES_HELD : WISHES).filter(({ id }) => id.includes(only)),
  results: { id: string; text: string; run: Seen; score: Score }[] = [];
const queue = [...all];
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    for (let one = queue.shift(); one; one = queue.shift()) {
      try {
        const seen = await run(one);
        results.push({ id: one.id, text: one.text, run: seen, score: scoreOf(one, seen) });
      } catch (error) {
        console.log(`${one.id}: ${error instanceof Error ? error.message.slice(0, 200) : "failed"}`);
      }
    }
  }),
);

const isRight = ({ missed, extra, news, silent }: Score) =>
  !missed.length && !extra.length && !news && !silent;
if (which !== "held")
  for (const { id, text, score, run } of results)
    if (!isRight(score) || run.says.length)
      console.log(
        `${isRight(score) ? "ok " : "BAD"} ${id}: ${text}\n    ${JSON.stringify(score)}\n    says: ${run.says.join(" ")}`,
      );
const sum = (of: (one: (typeof results)[number]) => number) => results.reduce((n, one) => n + of(one), 0),
  times = results.map(({ run }) => run.ms).sort((a, b) => a - b);
console.log({
  told: `${results.length} of ${all.length}`,
  allRight: results.filter(({ score }) => isRight(score)).length,
  wishes: `${sum(({ score }) => score.right)} of ${sum(({ score }) => score.right + score.missed.length)}`,
  neverAsked: sum(({ score }) => score.extra.length),
  takenForNews: results.filter(({ score }) => score.news === "changed the day").length,
  newsNotHeard: results.filter(({ score }) => score.news === "did not hear the news").length,
  silent: results.filter(({ score }) => score.silent).length,
  seconds: {
    middle: (times[Math.floor(times.length / 2)] ?? 0) / 1000,
    slowest: (times.at(-1) ?? 0) / 1000,
  },
});
if (out) writeFileSync(out, JSON.stringify(results, null, 1));
process.exit(0);
