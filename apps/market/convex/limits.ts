// Every cap in one place. The free Convex plan moves 1 GB of database traffic a month, so these numbers are the bill.
import { DAY, HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { components } from "./_generated/api";

/** Reality moves in steps this long. The city is always worked out one step ahead, so a screen never sees a jump. */
export const TICK_MS = 6_000;
/** With nobody watching for this long, the evening pauses. */
export const WATCH_MS = 45_000;
/** Most market minutes to catch up in one go. A longer absence pauses the evening instead of skipping it. */
export const CATCH_UP_MIN = 60;
/** A city nobody has opened for this long is cleared away. */
export const CITY_LIFE_MS = DAY;

export const CITIES_AWAKE = 40;
export const AGENTS = 8;
export const DREAMS_PER_AGENT = 5;
/** How far ahead a dream looks, in market minutes. */
export const DREAM_MIN = 180;
/** Agents that are still busy after this are stopped, and the ask goes on without them. */
export const ASK_BUSY_MS = 4 * MINUTE;
/** Plans nobody keeps are thrown away after this. Open worlds make every real write cost more. */
export const ASK_LIFE_MS = 15 * MINUTE;
export const QUESTION_CHARS = 280;

/** One agent, one ask. */
export const STEPS_PER_RUN = 24;
export const TOKENS_PER_RUN = 60_000;
export const TOKENS_PER_REPLY = 700;
export const MODEL_TIMEOUT_MS = 40_000;

/** Money is counted in millionths of a dollar. The prices are deliberately high, so an unknown model errs on the safe side. */
export const DOLLAR = 1_000_000;
export const PRICE_PER_TOKEN = { input: 3, output: 15 };
export const SPEND_PER_DAY = 5 * DOLLAR;
/** The most one agent may spend on one ask. The ask sets this aside for all eight at once, and they give back the rest. */
export const SPEND_PER_RUN = 0.15 * DOLLAR;

export const limiter = new RateLimiter(components.rateLimiter, {
  cityPerDay: { kind: "fixed window", rate: 400, period: DAY },
  cityPerVisitor: { kind: "fixed window", rate: 6, period: HOUR },
  askPerDay: { kind: "fixed window", rate: 120, period: DAY },
  askPerVisitor: { kind: "fixed window", rate: 6, period: HOUR },
  orderPerVisitor: { kind: "token bucket", rate: 6, period: MINUTE, capacity: 4 },
  orderPerCity: { kind: "token bucket", rate: 20, period: MINUTE, capacity: 10 },
  leverPerVisitor: { kind: "token bucket", rate: 30, period: MINUTE, capacity: 15 },
  modelSpend: { kind: "fixed window", rate: SPEND_PER_DAY, period: DAY },
});
