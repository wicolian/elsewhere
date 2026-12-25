// Every cap in one place. The free Convex plan moves 1 GB of database traffic a month, so these numbers are the bill.
import { DAY, HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { components } from "./_generated/api";
import { refuse } from "./access";
import type { MutationCtx } from "./_generated/server";

export const AGENTS = 8;
/** A day without an account is deleted this long after the last visit. */
export const DAY_LIFE_MS = 48 * HOUR;
/** Plans nobody keeps are thrown away after this. Open worlds make every real change cost more. */
export const ASK_LIFE_MS = 2 * HOUR;
/** An agent with a model that is not done by now is finished by the rules. */
export const THINK_MS = 45_000;
/** The pace of the rules, so that a person can follow what happens in the eight copies. */
export const STEP_MS = 350;

export const THINGS = 60, PEOPLE = 24;
/** People an account keeps between days. */
export const PEOPLE_KEPT = 100;
export const TITLE_CHARS = 80, NOTE_CHARS = 200, LETTER_CHARS = 600, TEXT_CHARS = 4_000;

export const limiter = new RateLimiter(components.rateLimiter, {
  dayPerVisitor: { kind: "fixed window", rate: 20, period: HOUR },
  dayPerDay: { kind: "fixed window", rate: 1_500, period: DAY },
  askPerVisitor: { kind: "fixed window", rate: 15, period: HOUR },
  askPerDay: { kind: "fixed window", rate: 500, period: DAY },
  changePerDay: { kind: "token bucket", rate: 60, period: MINUTE, capacity: 30 },
  answerPerLetter: { kind: "token bucket", rate: 6, period: MINUTE, capacity: 4 },
});

type Limit = Parameters<typeof limiter.limit>[1];
/** Stop with a sentence when this is one too many. */
export async function atMost(ctx: Pick<MutationCtx, "runMutation" | "runQuery">, name: Limit, key: string | undefined, sentence: string) {
  if (!(await limiter.limit(ctx, name, key === undefined ? {} : { key })).ok) refuse(sentence);
}
