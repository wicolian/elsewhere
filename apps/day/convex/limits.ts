// Every cap in one place. The free Convex plan moves 1 GB of database traffic a month, so these numbers are the bill.
import { DAY, HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import type { RateLimitConfig } from "@convex-dev/rate-limiter";
import { components } from "./_generated/api";
import { refuse } from "./access";
import type { MutationCtx } from "./_generated/server";

export const AGENTS = 8;
/** A model that has not read your words by now is not waited for. The rules read them. */
export const READ_MS = 12_000;
/** The most one reading may cost. Set aside before, and what is left comes back after. */
export const SPEND_PER_READING = 0.05 * 1_000_000;
/** A day without an account is deleted this long after the last visit. */
export const DAY_LIFE_MS = 48 * HOUR;
/** Plans nobody keeps are thrown away after this. Open worlds make every real change cost more. */
export const ASK_LIFE_MS = 2 * HOUR;
/** An agent with a model that is not done by now is finished by the rules. */
export const THINK_MS = 45_000;
/** How long the rules may take over what a model left, before we go on without that agent. */
export const RULES_MS = 15_000;
/** The pace of the rules, so that a person can follow what happens in the eight copies. */
export const STEP_MS = 300,
  LEVERS_PER_STEP = 3;

/** The longest anybody can speak in one go. */
export const SPEECH_SECONDS = 180;

/** The code for a phone works this long. After that the line goes back. */
export const CODE_LIFE_MS = 15 * MINUTE;
/** A phone that says nothing for this long gives its line to somebody else. */
export const SILENCE_MS = DAY;
/** Nobody reads three plans quicker than this. A number that comes sooner was meant for the plans before. */
export const GLANCE_MS = 4_000;
/** Two texts within this are one. */
export const BURST_MS = 1_500;

/** One agent, one ask. */
export const ROUNDS = 4,
  TOKENS_PER_REPLY = 900;
/** A whole day written down at once. */
export const TOKENS_PER_READING = 2_000;
/** Money is counted in millionths of a dollar. The prices are deliberately high, so an unknown model errs on the safe side. */
export const DOLLAR = 1_000_000;
export const PRICE_PER_TOKEN = { input: 3, output: 15 };
/** The most one agent may spend. The ask sets this aside for all eight at once, and they give back what is left. */
export const SPEND_PER_RUN = 0.15 * DOLLAR;
export const SPEND_PER_DAY = 20 * DOLLAR;

const LIMITS = {
  dayPerVisitor: { kind: "fixed window", rate: 60, period: HOUR },
  dayPerDay: { kind: "fixed window", rate: 1_500, period: DAY },
  askPerVisitor: { kind: "fixed window", rate: 60, period: HOUR },
  askPerDay: { kind: "fixed window", rate: 1_500, period: DAY },
  readPerVisitor: { kind: "fixed window", rate: 60, period: HOUR },
  readPerDay: { kind: "fixed window", rate: 2_000, period: DAY },
  changePerDay: { kind: "token bucket", rate: 60, period: MINUTE, capacity: 30 },
  voicePerVisitor: { kind: "fixed window", rate: 10, period: HOUR },
  voicePerDay: { kind: "fixed window", rate: 300, period: DAY },
  pairPerVisitor: { kind: "fixed window", rate: 6, period: HOUR },
  pairPerDay: { kind: "fixed window", rate: 150, period: DAY },
  textPerPhone: { kind: "fixed window", rate: 40, period: HOUR },
  strangerPerPhone: { kind: "fixed window", rate: 5, period: HOUR },
  hushPerPhone: { kind: "fixed window", rate: 1, period: HOUR },
  modelSpend: { kind: "fixed window", rate: SPEND_PER_DAY, period: DAY },
  calendarPerAccount: { kind: "fixed window", rate: 60, period: HOUR },
  calendarPerDay: { kind: "fixed window", rate: 3_000, period: DAY },
  mailPerAccount: { kind: "fixed window", rate: 40, period: DAY },
  mailPerDay: { kind: "fixed window", rate: 1_000, period: DAY },
  answerPerLetter: { kind: "token bucket", rate: 6, period: MINUTE, capacity: 4 },
} satisfies Record<string, RateLimitConfig>;
export const limiter = new RateLimiter(components.rateLimiter, LIMITS);

/** Stop with a sentence when this is one too many. It says what to do instead, or else when to come back. */
export async function atMost(
  ctx: MutationCtx,
  name: keyof typeof LIMITS,
  key: string | undefined,
  why: string,
  instead?: string,
) {
  const { ok, retryAfter } = await limiter.limit(ctx, name, key === undefined ? {} : { key });
  if (!ok) refuse(`${why} ${instead ?? `Try again ${after(retryAfter)}.`}`);
}

function after(ms: number): string {
  if (ms < MINUTE) return "in a moment";
  const [n, unit] = ms < 90 * MINUTE ? [Math.ceil(ms / MINUTE), "minute"] : [Math.ceil(ms / HOUR), "hour"];
  return `in ${n} ${unit}${n === 1 ? "" : "s"}`;
}
