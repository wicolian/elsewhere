// Every cap in one place. The free Convex plan moves 1 GB of database traffic a month, so these numbers are the bill.
import { DAY, HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import type { RateLimitConfig } from "@convex-dev/rate-limiter";
import { components } from "./_generated/api";
import { refuse } from "./access";
import type { MutationCtx } from "./_generated/server";

export const AGENTS = 8;
/** A model that has not read your words by now is not waited for. The rules read them. */
export const READ_MS = 16_000;
/** A server that was asleep may take this long to wake up. That is not the model's fault, so it comes on top. */
export const WAKE_MS = 9_000;
/** After this long the first answer is taken as it is, and nobody waits for a better one. */
export const LOOK_AGAIN_MS = 8_000;
/** Whoever looks over a day with some common sense gets at least this long for it. */
export const LOOK_OVER_MS = 9_000;
/** No answer after this long, and another model is asked the same next to it. */
export const ASK_TWICE_MS = 5_000;
/** One that thinks before it writes gets longer, before somebody else is asked too. */
export const THOUGHT_MS = 11_000;
/** Two read a whole day at once. When one of them is done, the other one gets this long. */
export const BOTH_MS = 3_500;
/** The most one reading may cost. Set aside before, and what is left comes back after. */
export const SPEND_PER_READING = 0.01 * 1_000_000;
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
  TOKENS_PER_REPLY = 2_000;
/** A whole day written down at once. */
export const TOKENS_PER_READING = 2_000;
/** A friend writes the whole day down, and what they would do. */
export const TOKENS_PER_FRIEND = 4_000;
/** What one that has to think first may think. */
export const TOKENS_TO_THINK = 3_000;
/** One way out of it, as steps, and then one look at all eight. */
export const TOKENS_PER_WAY = 1_600,
  WAY_MS = 14_000,
  /** Another one, for when the first falls through. Nobody waits long for that. */
  SPARE_WAY_MS = 5_000,
  CHOOSE_MS = 11_000;
/** What one look at that day says about each part of it. */
export const TOKENS_PER_SENSE = 3_000;
/** Money is counted in millionths of a dollar. The gateway says what a call cost. These prices are for a model that does not, and deliberately high. */
export const DOLLAR = 1_000_000;
export const PRICE_PER_TOKEN = { input: 3, output: 15 };
/** The most one agent may spend, a few times what it does. While it is set aside nobody else has it, so it is no more than that. The ask sets this aside for all eight at once, and they give back what is left. */
export const SPEND_PER_RUN = 0.0015 * DOLLAR;
export const SPEND_PER_DAY = DOLLAR;
/** The purse holds that much for a busy day, and fills up again this slowly. So a month of models costs a little over two dollars at
 * most: at ten Convex would close the whole site, and not only the models. */
const REFILL_PER_DAY = 0.04 * DOLLAR;
/** The purse was nearly empty when the judges came. So it is filled up once more, in parts, because it is kept in parts. */
const TOP_UPS = 8;
export const TOP_UP = 0.1 * DOLLAR;
/** Somebody says something to one planner, and it answers. */
export const TALK_ROUNDS = 6,
  TALK_MS = 20_000,
  SPEND_PER_TALK = 0.006 * DOLLAR;
/** Somebody talks to Dad. He is at a table with them, so he answers soon or not at all. */
export const DAD_ROUNDS = 4,
  DAD_MS = 9_000,
  DAD_HEARS = 200,
  DAD_SAYS = 170;
/** Ten sample days a day. What is left at Hedra is for films, and after these the gateway thinks for all eight. */
export const HEDRA_RUNS_PER_DAY = 20;
/** A film costs about 15 cents, so there is an end to them. */
const FILMS_IN_ALL = 30,
  FROM_CHRISTMAS = Date.UTC(2026, 11, 26);

/** The shop of a visitor (`shop/`) closes this long after they were last there. Its agents have a purse of their own. */
export const SHOP_LIFE_MS = HOUR;
export const SHOP_THINK_MS = 45_000,
  SHOP_ROUNDS = 20,
  SHOP_CALLS = 40;
export const SPEND_PER_JOB = 0.01 * DOLLAR,
  SHOP_SPEND_PER_DAY = 0.4 * DOLLAR,
  SHOP_REFILL_PER_DAY = 0.005 * DOLLAR;

/** An agent from outside (`shop/guest.ts`) is let in for this long, and says so much in one request at most. */
export const GUEST_LIFE_MS = 30 * MINUTE,
  GUEST_CHARS = 8_000;

/** A what if that nobody settles runs out after this. */
export const IF_LIFE_MS = DAY;

/** How often we look into calendars that are followed, all of them together. Composio's free plan has about three times that. */
const SYNCS_PER_DAY = 1_000;

/** How often the eight start by themselves, for everybody together. */
const HEALS_PER_DAY = 300;

/** What all visitors share in a day. */
const FOR_ALL = {
  day: 1_500,
  ask: 1_500,
  read: 2_000,
  voice: 600,
  pair: 150,
  shop: 500,
  job: 500,
  town: 500,
  teamPlan: 500,
  guest: 500,
  film: 10,
  talk: 1_000,
  speak: 1_500,
  weekend: 1_500,
};
/** Counted in a few places at once. In one place, visitors who arrive in the same second would stand in each other's way. */
const forAll = (rate: number, shards = 20) => ({ kind: "fixed window" as const, rate, period: DAY, shards });
/** One address gets a fifth of it at most, so nobody can close the place for everybody else. An office is one address too.
 * Counted in one place: in more, somebody is turned away when their two are empty and the others are not. */
const forOne = (rate: number) => ({ kind: "fixed window" as const, rate: rate / 5, period: DAY, shards: 1 });

/** Money: full for a rush, and then it comes back slowly. */
const aPurse = (capacity: number, rate: number, shards: number) => ({
  kind: "token bucket" as const,
  rate,
  period: DAY,
  capacity,
  shards,
});

const LIMITS = {
  dayPerVisitor: { kind: "fixed window", rate: 60, period: HOUR },
  dayPerAddress: forOne(FOR_ALL.day),
  dayPerDay: forAll(FOR_ALL.day),
  askPerVisitor: { kind: "fixed window", rate: 60, period: HOUR },
  askPerAddress: forOne(FOR_ALL.ask),
  askPerDay: forAll(FOR_ALL.ask),
  readPerVisitor: { kind: "fixed window", rate: 60, period: HOUR },
  readPerAddress: forOne(FOR_ALL.read),
  readPerDay: forAll(FOR_ALL.read),
  changePerDay: { kind: "token bucket", rate: 60, period: MINUTE, capacity: 30 },
  voicePerVisitor: { kind: "fixed window", rate: 40, period: HOUR },
  voicePerAddress: forOne(FOR_ALL.voice),
  voicePerDay: forAll(FOR_ALL.voice, 4),
  pairPerVisitor: { kind: "fixed window", rate: 6, period: HOUR },
  pairPerAddress: forOne(FOR_ALL.pair),
  pairPerDay: forAll(FOR_ALL.pair, 4),
  textPerPhone: { kind: "fixed window", rate: 40, period: HOUR },
  strangerPerPhone: { kind: "fixed window", rate: 5, period: HOUR },
  hushPerPhone: { kind: "fixed window", rate: 1, period: HOUR },
  shopPerVisitor: { kind: "fixed window", rate: 20, period: HOUR },
  shopPerAddress: forOne(FOR_ALL.shop),
  shopPerDay: forAll(FOR_ALL.shop),
  jobPerVisitor: { kind: "fixed window", rate: 20, period: HOUR },
  jobPerAddress: forOne(FOR_ALL.job),
  jobPerDay: forAll(FOR_ALL.job),
  changePerShop: { kind: "token bucket", rate: 120, period: MINUTE, capacity: 60 },
  // A town belongs to nobody, and planning for a team costs no model.
  townPerVisitor: { kind: "fixed window", rate: 20, period: HOUR },
  townPerAddress: forOne(FOR_ALL.town),
  townPerDay: forAll(FOR_ALL.town),
  teamPlanPerVisitor: { kind: "fixed window", rate: 40, period: HOUR },
  teamPlanPerAddress: forOne(FOR_ALL.teamPlan),
  teamPlanPerDay: forAll(FOR_ALL.teamPlan),
  changePerTown: { kind: "token bucket", rate: 60, period: MINUTE, capacity: 30 },
  // A weekend that a few people share costs no model either.
  weekendPerVisitor: { kind: "fixed window", rate: 20, period: HOUR },
  weekendPerAddress: forOne(FOR_ALL.weekend),
  weekendPerDay: forAll(FOR_ALL.weekend),
  changePerWeekend: { kind: "token bucket", rate: 120, period: MINUTE, capacity: 60 },
  teamPerAccount: { kind: "fixed window", rate: 10, period: DAY },
  guestPerVisitor: { kind: "fixed window", rate: 10, period: HOUR },
  guestPerAddress: forOne(FOR_ALL.guest),
  guestPerDay: forAll(FOR_ALL.guest),
  callPerGuest: { kind: "token bucket", rate: 60, period: MINUTE, capacity: 30 },
  callPerGuestInAll: { kind: "fixed window", rate: 300, period: HOUR },
  copyPerGuest: { kind: "fixed window", rate: 10, period: HOUR },
  shopSpend: aPurse(SHOP_SPEND_PER_DAY, SHOP_REFILL_PER_DAY, 2),
  modelSpend: aPurse(SPEND_PER_DAY, REFILL_PER_DAY, 4),
  topUp: { kind: "fixed window", rate: TOP_UPS, period: 60 * DAY, start: FROM_CHRISTMAS },
  // A run there costs a third of a cent.
  hedraPerDay: forAll(HEDRA_RUNS_PER_DAY, 1),
  filmPerVisitor: { kind: "fixed window", rate: 2, period: DAY },
  // Three people at one address have two each, and there is still something left for everybody else that day.
  filmPerAddress: { kind: "fixed window", rate: 6, period: DAY },
  filmPerDay: forAll(FOR_ALL.film, 1),
  filmInAll: { kind: "fixed window", rate: FILMS_IN_ALL, period: 60 * DAY, start: FROM_CHRISTMAS },
  talkPerVisitor: { kind: "fixed window", rate: 60, period: HOUR },
  talkPerAddress: forOne(FOR_ALL.talk),
  talkPerDay: forAll(FOR_ALL.talk),
  speakPerVisitor: { kind: "fixed window", rate: 80, period: HOUR },
  speakPerAddress: forOne(FOR_ALL.speak),
  speakPerDay: forAll(FOR_ALL.speak),
  calendarPerAccount: { kind: "fixed window", rate: 60, period: HOUR },
  calendarPerDay: { kind: "fixed window", rate: 3_000, period: DAY },
  // Whoever leaves the page open all day is looked at less often by the evening, and never not at all.
  syncPerAccount: { kind: "token bucket", rate: 100, period: DAY, capacity: 60 },
  syncPerDay: { kind: "fixed window", rate: SYNCS_PER_DAY, period: DAY },
  healPerAccount: { kind: "fixed window", rate: 4, period: DAY },
  healPerDay: { kind: "fixed window", rate: HEALS_PER_DAY, period: DAY },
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

/**
 * One more of something everybody shares. A visitor is whoever the browser says it is, so that count is only for honest
 * ones in a hurry. The address comes from Convex.
 */
export async function atMostForAll(
  ctx: MutationCtx,
  what: keyof typeof FOR_ALL,
  visitor: string,
  why: { visitor: string; all: string; instead?: string },
) {
  await atMost(ctx, `${what}PerVisitor`, visitor, why.visitor, why.instead);
  const { ip } = await ctx.meta.getRequestMetadata();
  if (ip) await atMost(ctx, `${what}PerAddress`, drawerOf(ip), "That is a lot from one place.", why.instead);
  await atMost(ctx, `${what}PerDay`, undefined, why.all, why.instead);
}

const DRAWERS = 4_096;
/**
 * We never write an address down, only which of the drawers it falls into. A million addresses share each of them. Whoever
 * has one IPv6 address has all that begin with the same four groups, so the rest of it does not count.
 */
export function drawerOf(ip: string): string {
  const [front = "", back] = ip.split("::").map((part) => part.split(":").filter(Boolean).join(":"));
  const isShort = back !== undefined && front.split(":").length < 4;
  const line = ip.includes(".") ? ip : isShort ? `${front}:0` : front.split(":").slice(0, 4).join(":");
  let drawer = 0;
  for (const letter of line) drawer = (drawer * 31 + letter.charCodeAt(0)) % DRAWERS;
  return String(drawer);
}

function after(ms: number): string {
  if (ms < MINUTE) return "in a moment";
  const [n, unit] = ms < 90 * MINUTE ? [Math.ceil(ms / MINUTE), "minute"] : [Math.ceil(ms / HOUR), "hour"];
  return `in ${n} ${unit}${n === 1 ? "" : "s"}`;
}
