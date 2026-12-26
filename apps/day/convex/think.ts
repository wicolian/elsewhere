"use node";
// The eight agents, with a model behind them, all in one action, so there is one cold start and not eight. What one of them
// does is in `agents/planner.ts`. How the model is reached, and what it cost, is here.
import { getServiceToken } from "convex/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import type { ActionCtx } from "./_generated/server";
import { onHedra } from "./agents/hedra";
import { plan } from "./agents/planner";
import type { Brief, Job } from "./agents/planner";
import { GATEWAY } from "./gateway";
import { DOLLAR, PRICE_PER_TOKEN, SPEND_PER_RUN } from "./limits";
import { report, watched } from "./report";
import { traced } from "./trace";
import type { Piece } from "./trace";

const loadedAt = Date.now();
export const work = internalAction({
  args: { ask: v.id("asks") },
  handler: (ctx, args) =>
    watched("think.work", async () => {
      const began = Date.now();
      const [found, model] = await Promise.all([ctx.runQuery(internal.crew.briefs, args), theModel()]);
      if (!found) return;
      const { takenIn, ...rest } = found;
      const taken = await Promise.all(takenIn.map((at) => ctx.runQuery(internal.crew.dayIn, at)));
      const brief: Brief = { ...rest, taken };
      const hedra = await onHedra(ctx, brief);
      const { isSample, startedAt } = brief,
        isAgain = brief.jobs.every(({ others }) => others);
      const what = isAgain ? "Another go" : "Eight planners";
      await traced(
        {
          ...{ ask: args.ask, isSample, name: what, op: "day.plan", since: isAgain ? began : startedAt },
          facts: { "day.planners": brief.jobs.length, "day.things": brief.day.things.length },
        },
        (its) => {
          // Nothing of ours runs before this file is loaded, so only the clock can tell that somebody waited for it.
          if (!isAgain)
            its.told({
              ...{ name: "wait for a server", op: "day.queue", from: new Date(startedAt), to: new Date(began) },
              facts: { "server.cold": loadedAt > startedAt },
            });
          its.told({ name: "read the day", op: "day.copy", from: new Date(began), to: new Date() });
          return Promise.all(
            brief.jobs.map((job) => {
              const own = hedra.get(job.agent);
              return think(ctx, brief, job, [...(own ? [own] : []), ...(model ? [model] : [])], its);
            }),
          );
        },
      );
    }),
});

/** Does nothing but load this file, see `awake.ts`. */
export const warmUp = internalAction({ args: {}, handler: async () => {} });

export type Model = {
  providerId: string;
  modelId: string;
  url: string;
  apiKey: string;
  /** What to call it on the page, when it is not the one that thinks for everybody. */
  name?: string;
  /** How long to wait for it, when somebody else could still do the job. */
  patience?: number;
};
/** The model that is set up here, or null when it cannot be reached. */
export async function theModel(modelId = process.env.AGENT_MODEL): Promise<Model | null> {
  // Every call of a Node action has an environment of its own. `env` from `_generated/server` is the one the file was loaded in.
  const { AGENT_BASE_URL: url, AGENT_API_KEY: apiKey = "none" } = process.env;
  process.env.MASTRA_TELEMETRY_DISABLED = "1";
  if (!modelId) return null;
  if (url) return { providerId: "own", modelId, url, apiKey };
  try {
    return { providerId: "gateway", modelId, url: GATEWAY, apiKey: await getServiceToken("ai-gateway") };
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
}: Model): { providerOptions?: Record<string, Record<string, Json>> } =>
  providerId === "gateway"
    ? {
        providerOptions: {
          gateway: { provider: { zdr: true, data_collection: "deny" }, reasoning: { enabled: false } },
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
        (its) => plan(ctx, brief, job, model, so, its),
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
