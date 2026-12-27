"use node";
// The eight agents, with a model behind them, all in one action, so there is one cold start and not eight. What one of them
// does is in `agents/planner.ts`. How the model is reached, and what it cost, is here.
import { getServiceToken } from "convex/server";
import { v } from "convex/values";
import { canBeOutdone, plan, promise, TEMPERS } from "day-rules";
import type { Day } from "day-rules";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { askTheFriends } from "./agents/friends";
import { onHedra } from "./agents/hedra";
import { plan as letPlan } from "./agents/planner";
import type { Brief, Job } from "./agents/planner";
import { compareThem, known } from "./compare";
import type { Known } from "./compare";
import { GATEWAY } from "./gateway";
import { DOLLAR, PRICE_PER_TOKEN, SPEND_PER_RUN } from "./limits";
import { report, watched } from "./report";
import { traced } from "./trace";
import type { Piece } from "./trace";
import { friendModel } from "./words/friend";

const loadedAt = Date.now();
/**
 * The eight think, and are compared, and whoever has the same day as somebody else thinks again. All in one action: another
 * one would have to be started, and would find out about the day all over again what this one knows already.
 */
export const work = internalAction({
  args: { ask: v.id("asks") },
  handler: (ctx, { ask }) =>
    watched("think.work", async () => {
      const began = Date.now(),
        same = known();
      try {
        for (let isFirst = true; await round(ctx, ask, same, isFirst ? began : null); isFirst = false);
      } finally {
        await ctx.runMutation(internal.crew.letGo, { ask });
      }
    }),
});

/** Everybody who has to think does, and then all eight are compared. False when that was the last time. */
async function round(ctx: ActionCtx, ask: Id<"asks">, same: Known, began: number | null): Promise<boolean> {
  const from = new Date(began ?? Date.now());
  let order: Id<"agents">[] | undefined;
  const [found, model] = await Promise.all([ctx.runQuery(internal.crew.briefs, { ask }), theModel()]);
  if (found) {
    const { takenIn, ...rest } = found;
    const taken = await Promise.all(takenIn.map((at) => ctx.runQuery(internal.crew.dayIn, at)));
    const brief: Brief = { ...rest, day: same(rest.day), taken };
    const hedra = brief.day.friend ? new Map<Id<"agents">, Model>() : await onHedra(ctx, brief);
    const { isSample, startedAt, jobs, day } = brief;
    await traced(
      {
        ...{ ask, isSample, name: began ? "Eight planners" : "Another go", op: "day.plan" },
        since: began ? startedAt : from.getTime(),
        facts: { "day.planners": jobs.length, "day.things": day.things.length },
      },
      async (its) => {
        // Nothing of ours runs before this file is loaded, so only the clock can tell that somebody waited for it.
        if (began)
          its.told({
            ...{ name: "wait for a server", op: "day.queue", from: new Date(startedAt), to: from },
            facts: { "server.cold": loadedAt > startedAt },
          });
        its.told({ name: "read the day", op: "day.copy", from, to: new Date() });
        const friend = day.friend ? await friendModel() : null;
        if (friend) return void (order = await askTheFriends(ctx, brief, friend, its));
        const thinking = Promise.all(
          jobs.map((job) => {
            const own = hedra.get(job.agent);
            return think(ctx, brief, job, [...(own ? [own] : []), ...(model ? [model] : [])], its);
          }),
        );
        if (began) await lookAhead(day, its);
        await thinking;
      },
    );
  }
  const isMine = await whenAllAreDone(ctx, ask);
  if (isMine) await compareThem(ctx, ask, same, order);
  return isMine;
}

/** So long until all eight have sent their question off. Then nobody needs this machine until the first answer is there. */
const SENT_MS = 350;
/**
 * What comes after the thinking needs a long look at every way the day can go. It is taken now, while all eight wait for the
 * model, and kept with the day.
 */
async function lookAhead(day: Day, its: Piece) {
  await soon(SENT_MS);
  its.piece({ name: "look ahead", op: "day.rules" }, () => {
    for (const { key } of TEMPERS) {
      const { day: made } = plan(day, key);
      promise(key, day, made);
      canBeOutdone(day, { key, day: made });
    }
  });
}
const soon = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** The rules may still be at it, for whoever they took over from. They need a second or two. */
const LOOK_MS = 100,
  RULES_NEED_MS = 10_000;
async function whenAllAreDone(ctx: ActionCtx, ask: Id<"asks">): Promise<boolean> {
  for (const since = Date.now(); Date.now() - since < RULES_NEED_MS; await soon(LOOK_MS)) {
    const isMine = await ctx.runMutation(internal.crew.claim, { ask });
    if (isMine === null) return false;
    if (isMine) return true;
  }
  return false;
}

/** Does nothing but load this file, see `awake.ts`. */
export const warmUp = internalAction({ args: {}, handler: async () => {} });

export type Model = {
  providerId: string;
  modelId: string;
  url: string;
  apiKey: string;
  /** What to call it on the page, when it is not the one that thinks for everybody. */
  name?: string;
  /** How much it thinks before it writes, for one that cannot do without: "low". */
  effort?: string;
  /** How long to wait for it, when somebody else could still do the job. */
  patience?: number;
};
/** The model that is set up here, or null when it cannot be reached. "minimax/minimax-m4@low" thinks a little first. */
export async function theModel(set = process.env.AGENT_MODEL): Promise<Model | null> {
  // Every call of a Node action has an environment of its own. `env` from `_generated/server` is the one the file was loaded in.
  const { AGENT_BASE_URL: url, AGENT_API_KEY: apiKey = "none" } = process.env;
  process.env.MASTRA_TELEMETRY_DISABLED = "1";
  const [modelId, effort] = (set ?? "").split("@");
  if (!modelId) return null;
  const its = { modelId, ...(effort ? { effort } : {}) };
  if (url) return { providerId: "own", ...its, url, apiKey };
  try {
    return { providerId: "gateway", ...its, url: GATEWAY, apiKey: await getServiceToken("ai-gateway") };
  } catch (error) {
    // This is about the setup and knows nothing of anybody's day, so it can be told in full.
    console.warn(`The AI gateway is not there: ${error instanceof Error ? error.message : "unknown error"}`);
    await report("think.gateway", error);
    return null;
  }
}

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
/**
 * Nobody keeps what people write about their day. And no thinking out loud first: with the list of what can be done, a small
 * model is as good without it, and four times as quick.
 */
export const howWeAsk = ({
  providerId,
  effort,
}: Model): { providerOptions?: Record<string, Record<string, Json>> } =>
  providerId === "gateway"
    ? {
        providerOptions: {
          gateway: {
            provider: { zdr: true, data_collection: "deny" },
            reasoning: effort ? { effort } : { enabled: false },
          },
        },
      }
    : providerId === "hedra"
      ? { providerOptions: { hedra: { reasoningEffort: "none" } } }
      : process.env.AGENT_REASONING === "none"
        ? { providerOptions: { own: { reasoningEffort: "none" } } }
        : {};

type Usage = { inputTokens?: number; outputTokens?: number; raw?: unknown } | undefined;
/** In millionths of a dollar. The gateway knows it to the cent. */
export function costOf(usage: Usage): number {
  const told = (usage?.raw as { raw?: { cost?: unknown } } | undefined)?.raw?.cost;
  return typeof told === "number"
    ? told * DOLLAR
    : (usage?.inputTokens ?? 0) * PRICE_PER_TOKEN.input + (usage?.outputTokens ?? 0) * PRICE_PER_TOKEN.output;
}

/**
 * One agent. The model picks, and code does the rest: it lists what can be done, says after every turn what is still broken,
 * sends a plan back that does not do what its name says, and takes out what was not needed. Whatever goes wrong here goes
 * wrong for this agent only: the next model takes over if nothing was changed yet, and otherwise the rules finish its day.
 */
async function think(ctx: ActionCtx, brief: Brief, job: Job, models: Model[], its: Piece) {
  const { agent, lease } = job;
  const so = { turns: 0 };
  let spent = 0,
    by: string | undefined,
    problem: unknown = models.length ? null : new Error("There is no model to ask");
  for (const model of models) {
    try {
      spent = SPEND_PER_RUN;
      const facts = {
        "gen_ai.operation.name": "invoke_agent",
        "gen_ai.agent.name": job.temper,
        "gen_ai.request.model": model.modelId,
        "gen_ai.conversation.id": job.agent,
        "planner.again": !!job.others,
      };
      spent = await its.piece(
        { name: `invoke_agent ${job.temper}`, op: "gen_ai.invoke_agent", facts },
        async (its) => {
          const cost = await letPlan(ctx, brief, job, model, so, its);
          its.note({ "day.planner.dollars": cost / DOLLAR });
          return cost;
        },
      );
      [by, problem] = [model.name, null];
      break;
    } catch (error) {
      problem = error;
      if (so.turns) break;
    }
  }
  // The kind of error and nothing else: the message may quote the day.
  if (problem)
    console.warn(
      `An agent goes on by the rules: ${problem instanceof Error ? problem.name : "unknown error"}`,
    );
  await ctx.runMutation(internal.crew.thought, { agent, lease, by, spent: Math.min(spent, SPEND_PER_RUN) });
  // Having no model at all is a choice, or was told already.
  if (problem && models.length) await report("think.work", problem);
}
