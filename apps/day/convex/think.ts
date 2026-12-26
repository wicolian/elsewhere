"use node";
// The eight agents, with a model behind them. They run on Mastra, all in one action, so there is one cold start and not
// eight. Each has the levers of `day-rules` as its tools, and the copy those work on is decided here, not by the model.
import { Agent } from "@mastra/core/agent";
import { noopLogger } from "@mastra/core/logger";
import { createTool } from "@mastra/core/tools";
import { getServiceToken } from "convex/server";
import type { FunctionReturnType } from "convex/server";
import { v } from "convex/values";
import { LEVERS, TEMPERS, tidied, truer, unkept, untrue, ways } from "day-rules";
import type { Day, Temper } from "day-rules";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import type { ActionCtx } from "./_generated/server";
import { instructions, tellDay, tellMissed, tellUnkept, tellWays } from "./brief";
import type { Pull } from "./crew";
import { GATEWAY } from "./gateway";
import { DOLLAR, PRICE_PER_TOKEN, ROUNDS, SPEND_PER_RUN, THINK_MS, TOKENS_PER_REPLY } from "./limits";
import { report, watched } from "./report";

type Brief = NonNullable<FunctionReturnType<typeof internal.crew.briefs>>;
type Job = Brief["jobs"][number];

export const work = internalAction({
  args: { ask: v.id("asks") },
  handler: (ctx, args) =>
    watched("think.work", async () => {
      const brief = await ctx.runQuery(internal.crew.briefs, args);
      const model = await theModel();
      if (brief) await Promise.all(brief.jobs.map((job) => think(ctx, brief, job, model)));
    }),
});

/**
 * Does nothing but load this file. Something has just gone wrong, so somebody is about to ask, and loading the agents takes
 * longer than their first thought.
 */
export const warmUp = internalAction({ args: {}, handler: async () => {} });

type Model = { providerId: string; modelId: string; url: string; apiKey: string };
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

/**
 * Nobody keeps what people write about their day. And no thinking out loud first: with the list of what can be done, a small
 * model is as good without it, and four times as quick.
 */
export const howWeAsk = ({ providerId }: Model) =>
  providerId === "gateway"
    ? {
        providerOptions: {
          gateway: { provider: { zdr: true, data_collection: "deny" }, reasoning: { enabled: false } },
        },
      }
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
 * wrong for this agent only, and the rules finish its day.
 */
async function think(ctx: ActionCtx, brief: Brief, job: Job, model: Model | null) {
  const { agent, lease } = job;
  let spent = 0,
    problem: unknown = null;
  try {
    if (!model) throw new Error("There is no model to ask");
    spent = SPEND_PER_RUN;
    spent = await plan(ctx, brief, job, model);
  } catch (error) {
    // The kind of error and nothing else: the message may quote the day.
    console.warn(`An agent goes on by the rules: ${error instanceof Error ? error.name : "unknown error"}`);
    problem = error;
  }
  await ctx.runMutation(internal.crew.thought, { agent, lease, spent: Math.min(spent, SPEND_PER_RUN) });
  // Having no model at all is a choice, or was told already.
  if (problem && model) await report("think.work", problem);
}

/** Lets the model work on its copy until the day works or its turns are over. Returns what that cost. */
async function plan(
  ctx: ActionCtx,
  { day: before, taken }: Brief,
  { agent, lease, temper: key, others }: Job,
  model: Model,
) {
  const temper = TEMPERS.find((one) => one.key === key)!;
  const pullIn = (pulls: Pull[], isAfresh = false) =>
    ctx.runMutation(internal.crew.tryLevers, { agent, lease, pulls, isAfresh });
  const at = { now: before, works: null as Day | null, isDone: false, turns: 0 };
  const pull = perTurn(async (pulls: Pull[]) => {
    const { says, day, works } = await pullIn(pulls);
    at.turns++;
    if (!day) {
      at.isDone = true;
      return says;
    }
    at.now = day;
    // Once is enough. Whoever is here a second time was sent back already, to be different.
    const missed = works && !at.works && !others && at.turns < ROUNDS ? missing(temper, before, day) : null;
    if (works) at.works = day;
    at.isDone = works && !missed;
    if (at.isDone) return says;
    const more = [...(missed ? [missed] : []), tellWays(ways(before, day, temper))];
    return says.map((one, i) => (i === says.length - 1 ? [one, ...more].join("\n") : one));
  });
  const mind = new Agent({
    id: `day-${agent}`,
    name: "Planner",
    instructions: instructions(temper, ROUNDS),
    model,
    tools: tools(pull),
    maxRetries: 2,
  });
  // Its own log quotes what a provider complains about, and that may quote the day.
  mind.__setLogger(noopLogger);
  const told = [tellDay(before), tellWays(ways(before, before, temper)), ...(others ? [others] : [])];
  const { totalUsage } = await mind.generate(told.join("\n\n"), {
    maxSteps: ROUNDS,
    stopWhen: () => at.isDone,
    toolCallConcurrency: LEVERS.length,
    modelSettings: { maxOutputTokens: TOKENS_PER_REPLY },
    abortSignal: AbortSignal.timeout(THINK_MS),
    ...howWeAsk(model),
  });
  const least = at.works && tidied(before, at.works, temper, at.now, others ? taken : []);
  if (least?.length) await pullIn(least as Pull[], true);
  return costOf(await totalUsage);
}

/** The levers of the rules, as tools. None of them takes a world: which copy they work on was decided before the model spoke. */
const tools = (pull: (one: Pull) => Promise<string>) =>
  Object.fromEntries(
    LEVERS.map(({ name, says, args }) => [
      name,
      createTool({
        id: name,
        description: says,
        inputSchema: args,
        execute: (given) => pull({ name, args: { ...(given as object) } }),
      }),
    ]),
  );

/** What they asked for, or what the name of a plan says, and the plan does not do, unless nobody could. */
function missing(temper: Temper, before: Day, day: Day): string | null {
  const wishes = unkept(before, day).filter(({ never }) => !never);
  if (wishes.length) return tellUnkept(wishes.map(({ says }) => says));
  const missed = untrue(before, day, temper);
  return missed && tellMissed(temper, missed, truer(before, day, temper));
}

/** Calls of one turn arrive one by one, a moment apart. */
const SAME_TURN_MS = 5;

/**
 * A model pulls several levers in one turn, and Mastra calls a tool for each. This makes one mutation of them, in the order
 * the model wrote them, and gives every call its own answer.
 */
function perTurn<Call, Answer>(send: (calls: Call[]) => Promise<Answer[]>) {
  let calls: Call[] = [],
    answers: Promise<Answer[]> | null = null;
  const sendAll = async () => {
    await new Promise((soon) => setTimeout(soon, SAME_TURN_MS));
    const turn = calls;
    [calls, answers] = [[], null];
    return await send(turn);
  };
  return async (call: Call): Promise<Answer> => {
    const place = calls.push(call) - 1;
    answers ??= sendAll();
    return (await answers)[place]!;
  };
}
