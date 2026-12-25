// Eight agents, one loop. With a model they think for themselves, without one they search. Both have the same hands:
// the app's own public mutations, and dreams.
import type { FunctionReturnType } from "convex/server";
import { ConvexError, v } from "convex/values";
import { clock, ISLES, LAST_ORDERS } from "market-sim";
import type { IsleId } from "market-sim";
import { internal } from "./_generated/api";
import { env, internalAction } from "./_generated/server";
import type { ActionCtx } from "./_generated/server";
import { AGENTS, DREAMS_PER_AGENT, PRICE_PER_TOKEN, STEPS_PER_RUN, TOKENS_PER_REPLY, TOKENS_PER_RUN } from "./limits";
import { chat, guessTokens, ModelError } from "./model";
import type { Message, Model } from "./model";
import { hiringCost, sceneFor, search, TEMPERS, withPull } from "./search";
import type { Evening, Mix, Pull } from "./search";
import { TOOLS, toolsFor } from "./tools";

/** The visitor asked something else, or the agent ran out of time. Nobody is waiting for this agent any more. */
class NotNeeded extends Error {}

export const work = internalAction({
  args: { agent: v.id("agents") },
  handler: async (ctx, args) => {
    try {
      const job = await ctx.runQuery(internal.roster.job, args);
      if (!job) return;
      const plan = job.mode === "ai" ? await think(ctx, job) : await lookAround(ctx, job);
      await decide(ctx, job, plan);
      await ctx.runMutation(internal.roster.finish, args);
    } catch (error) {
      if (error instanceof NotNeeded) return;
      console.error(error);
      await ctx.runMutation(internal.roster.fail, { ...args, why: error instanceof ModelError ? error.message : "Something went wrong here" });
    }
  },
});

type Job = NonNullable<FunctionReturnType<typeof internal.roster.job>>;

/** One evening with this mix pulled on top of what is already in the agent's world. */
async function dream(ctx: ActionCtx, job: Job, mix: Mix) {
  return (await ctx.runMutation(internal.dreams.live, { ask: job.ask, agent: job.agent, mix })) ?? stopWorking();
}
function stopWorking(): never {
  throw new NotNeeded();
}
const tell = (ctx: ActionCtx, job: Job, state: "acting" | "dreaming", doing: string) =>
  ctx.runMutation(internal.roster.tell, { agent: job.agent, state, doing });

/** Pull one lever in the agent's own world. The market may refuse, and says why. */
async function pull(ctx: ActionCtx, job: Job, { name, args }: Pull): Promise<{ ok: boolean; says: string }> {
  try {
    const says = await ctx.runMutation(TOOLS[name]!, { world: job.world, city: job.city, visitor: job.visitor, ...args });
    await ctx.runMutation(internal.roster.did, { agent: job.agent, pull: { name, args, says } });
    return { ok: true, says };
  } catch (error) {
    if (error instanceof ConvexError) return { ok: false, says: String(error.data) };
    // Wrong argument types from a model end up here. Anything the validators refuse has changed nothing.
    if (/Validat/i.test(String(error))) return { ok: false, says: `Those are not valid arguments for ${name}.` };
    throw error;
  }
}

/** Leave exactly the best mix in the agent's world, because that world is what a merge would make real. */
async function decide(ctx: ActionCtx, job: Job, plan: { inWorld: Mix; best: Mix }) {
  const same = JSON.stringify(plan.inWorld) === JSON.stringify(plan.best);
  if (same) return;
  if (plan.inWorld.length) await startOver(ctx, job);
  for (const step of plan.best) await pull(ctx, job, step);
}
async function startOver(ctx: ActionCtx, job: Job) {
  job.world = (await ctx.runMutation(internal.roster.startOver, { agent: job.agent })) ?? stopWorking();
}

// ---- without a model ----

async function lookAround(ctx: ActionCtx, job: Job) {
  const best = await search(TEMPERS[job.index]!, sceneFor(job.minute, job.wish), job.wish, DREAMS_PER_AGENT, {
    tryOut: async (mix) => {
      await tell(ctx, job, "dreaming", mix.length ? `Living tonight with ${mix.length} ${mix.length === 1 ? "change" : "changes"}` : "Living tonight as it is");
      return dream(ctx, job, mix);
    },
    peek: () => ctx.runQuery(internal.roster.leader, { agent: job.agent }),
  });
  await tell(ctx, job, "acting", "Putting the best plan together");
  return { inWorld: [], best };
}

// ---- with a model ----

async function think(ctx: ActionCtx, job: Job) {
  const model: Model = { url: env.AGENT_BASE_URL!, key: env.AGENT_API_KEY!, name: env.AGENT_MODEL! };
  const tools = toolsFor(job.wish);
  const messages: Message[] = [
    { role: "system", content: instructions(job) },
    { role: "user", content: `${job.question}\n\n${await ctx.runQuery(internal.roster.look, { world: job.world, city: job.city })}` },
  ];
  let inWorld: Mix = [], best: Mix | null = null, dreams = 0, tokens = 0;

  for (let step = 0; step < STEPS_PER_RUN && tokens < TOKENS_PER_RUN; step++) {
    const reserved = guessTokens(messages, tools) * PRICE_PER_TOKEN.input + TOKENS_PER_REPLY * PRICE_PER_TOKEN.output;
    if (!(await ctx.runMutation(internal.roster.reserve, { agent: job.agent, cost: reserved }))) {
      if (best) break;
      throw new ModelError("The AI budget for today is used up");
    }
    // If the call fails the reservation stays spent: the endpoint may have charged for it.
    const reply = await chat(model, messages, tools);
    tokens += reply.input + reply.output;
    await ctx.runMutation(internal.roster.settle, { unused: reserved - reply.input * PRICE_PER_TOKEN.input - reply.output * PRICE_PER_TOKEN.output });
    messages.push(reply.message);
    if (!reply.message.tool_calls) {
      if (best) break;
      messages.push({ role: "user", content: "Use the tools. Pull at least one lever or none, then call dream to see how the evening goes." });
      continue;
    }
    let finished = false;
    for (const { id, function: call } of reply.message.tool_calls) {
      const answer = await use(call.name, call.arguments);
      if (answer === null) finished = true;
      messages.push({ role: "tool", tool_call_id: id, content: answer ?? "Done." });
    }
    if (finished) break;
  }
  if (!best) {
    // It acted but never looked at the result. A plan without an evening behind it cannot be ranked.
    await tell(ctx, job, "dreaming", "Living tonight with this plan");
    await dream(ctx, job, []);
    best = inWorld;
  }
  return { inWorld, best };

  /** Carry out one tool call. Returns what to tell the model, or null when it is finished. */
  async function use(name: string, json: string): Promise<string | null> {
    if (name === "finish") return best ? null : "Call dream at least once before you finish.";
    if (name === "start_over") {
      await startOver(ctx, job);
      inWorld = [];
      return "Your world is the real city again, as it is right now.";
    }
    if (name === "dream") {
      if (dreams === DREAMS_PER_AGENT) return "You have lived all the evenings you get. Call finish.";
      await tell(ctx, job, "dreaming", `Living tonight for the ${["first", "second", "third", "fourth", "fifth"][dreams] ?? "next"} time`);
      const lived = await dream(ctx, job, []);
      dreams++;
      if (lived.best) best = inWorld;
      return `${describe(lived.evening)} ${lived.best ? "This is your best evening so far." : "An earlier evening was better."} ${DREAMS_PER_AGENT - dreams} evenings left.`;
    }
    if (!tools.some((tool) => tool.function.name === name) || !TOOLS[name]) return `There is no tool called ${name}.`;
    let args: Pull["args"];
    try {
      args = JSON.parse(json || "{}");
    } catch {
      return "Those arguments are not valid JSON.";
    }
    const next = withPull(inWorld, { name, args });
    const { budget } = job.wish;
    if (budget !== null && hiringCost(next, job.minute) > budget) return `That goes over the ${budget} coins the visitor wants to spend on hiring.`;
    const { ok, says } = await pull(ctx, job, { name, args });
    if (ok) inWorld = next;
    return says;
  }
}

const instructions = (job: Job) => `You are ${TEMPERS[job.index]!.name}, one of ${AGENTS} dispatchers of a floating night market. ${TEMPERS[job.index]!.brief}
A visitor asks a question about tonight. Find a plan that answers it. You work in a private copy of the running city, so nothing you do is real until the visitor keeps your plan.
Pull levers with the tools, then call dream to live the rest of the evening and see what happens. Change something and dream again. You get ${DREAMS_PER_AGENT} evenings. Your best one counts, so call finish when you cannot improve it.
Every lever has a cost or a downside. Do what the visitor asks and nothing they ruled out.${job.wish.budget === null ? "" : ` Spend at most ${job.wish.budget} coins on hiring.`}
Times are market minutes: 0 is 6:00 pm, 300 is closing time. Last orders are at ${LAST_ORDERS}.`;

function describe({ stats, onTimePct, isles }: Evening): string {
  const hard = Object.entries(isles).filter(([, { late, lost }]) => late + lost > 0)
    .map(([isle, { done, late, lost }]) => `${ISLES[isle as IsleId].name} ${late} late and ${lost} lost of ${done + lost}`);
  return `By ${clock(stats.minute)}: ${onTimePct} percent on time, ${stats.late} late, ${stats.lost} lost, ${stats.angry} angry, ${stats.cash} coins, riders busy ${stats.load} percent of the time. ${hard.length ? `Trouble: ${hard.join("; ")}.` : "No trouble anywhere."}`;
}
