// Eight agents, one loop. With a model they think for themselves, without one they search. Both have the same hands:
// the app's own public mutations, and dreams.
import type { FunctionReturnType } from "convex/server";
import { ConvexError, v } from "convex/values";
import { clock, ISLES, LAST_ORDERS, LEVERS } from "market-sim";
import type { IsleId } from "market-sim";
import { internal } from "./_generated/api";
import { env, internalAction } from "./_generated/server";
import type { ActionCtx } from "./_generated/server";
import { dream, NTH } from "./dreams";
import { AGENTS, DREAMS_PER_AGENT, PRICE_PER_TOKEN, SPEND_PER_RUN, STEPS_PER_RUN, TOKENS_PER_REPLY, TOKENS_PER_RUN } from "./limits";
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
    const purse: Purse = { left: SPEND_PER_RUN };
    try {
      const job = await ctx.runQuery(internal.roster.job, args);
      if (!job) return;
      const plan = job.mode === "ai" ? await think(ctx, job, purse) : await lookAround(ctx, job);
      if ((await ctx.runMutation(internal.roster.decide, { ...args, plan })) === null) stopWorking();
    } catch (error) {
      if (error instanceof NotNeeded) return;
      console.error(error);
      await ctx.runMutation(internal.roster.fail, { ...args, why: error instanceof ModelError ? error.message : "Something went wrong here" });
    } finally {
      // Scheduled, so it is tried again when all eight do this at the same moment.
      await ctx.scheduler.runAfter(0, internal.roster.giveBack, { ...args, unused: purse.left });
    }
  },
});

/** What this agent may still spend, in millionths of a dollar. The ask has already taken it from the day's budget. */
type Purse = { left: number };
type Job = NonNullable<FunctionReturnType<typeof internal.roster.job>>;

const live = async (ctx: ActionCtx, job: Job, mix: Mix) => (await dream(ctx, job, mix)) ?? stopWorking();
function stopWorking(): never {
  throw new NotNeeded();
}
const tell = (ctx: ActionCtx, job: Job, doing: string) => ctx.runMutation(internal.roster.tell, { agent: job.agent, doing });

/** Pull one lever in the agent's own world. The market may refuse, and says why. */
async function pull(ctx: ActionCtx, job: Job, { name, args }: Pull): Promise<{ ok: boolean; says: string }> {
  try {
    const says = await ctx.runMutation(TOOLS[name]!, { ...args, world: job.world, city: job.city, visitor: job.visitor });
    await ctx.runMutation(internal.roster.did, { agent: job.agent, pull: { name, args, says } });
    return { ok: true, says };
  } catch (error) {
    if (error instanceof ConvexError) return { ok: false, says: String(error.data) };
    // The validators refused an argument of the wrong type. Nothing has changed.
    if (/Validat/i.test(String(error))) return { ok: false, says: `Those are not valid arguments for ${name}.` };
    throw error;
  }
}

// ---- without a model ----

const lookAround = (ctx: ActionCtx, job: Job): Promise<Mix> =>
  search(TEMPERS[job.index]!, sceneFor(job.minute, job.wish), job.wish, DREAMS_PER_AGENT, {
    tryOut: (mix) => live(ctx, job, mix),
    peek: () => ctx.runQuery(internal.roster.leader, { agent: job.agent }),
  });

// ---- with a model ----

async function think(ctx: ActionCtx, job: Job, purse: Purse): Promise<Mix> {
  const model: Model = { url: env.AGENT_BASE_URL!, key: env.AGENT_API_KEY!, name: env.AGENT_MODEL! };
  const tools = toolsFor(job.wish);
  const messages: Message[] = [
    { role: "system", content: instructions(job) },
    { role: "user", content: `${job.question}\n\n${await ctx.runQuery(internal.roster.look, { world: job.world, city: job.city })}` },
  ];
  let inWorld: Mix = [], best: Mix | null = null, dreams = 0, tokens = 0;

  for (let step = 0; step < STEPS_PER_RUN && tokens < TOKENS_PER_RUN; step++) {
    const most = guessTokens(messages, tools) * PRICE_PER_TOKEN.input + TOKENS_PER_REPLY * PRICE_PER_TOKEN.output;
    if (most > purse.left) {
      if (best) break;
      throw new ModelError("This agent has used up its AI budget.");
    }
    if (!(await ctx.runQuery(internal.roster.wanted, { agent: job.agent }))) stopWorking();
    // Taken before the call. If the call fails it stays spent: the endpoint may have charged for it.
    purse.left -= most;
    const reply = await chat(model, messages, tools);
    purse.left += most - reply.input * PRICE_PER_TOKEN.input - reply.output * PRICE_PER_TOKEN.output;
    tokens += reply.input + reply.output;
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
    await tell(ctx, job, "Living tonight with this plan");
    await live(ctx, job, []);
    best = inWorld;
  }
  return best;

  /** Carry out one tool call. Returns what to tell the model, or null when it is finished. */
  async function use(name: string, json: string): Promise<string | null> {
    if (name === "finish") return best ? null : "Call dream at least once before you finish.";
    if (name === "start_over") {
      job.world = (await ctx.runMutation(internal.roster.startOver, { agent: job.agent })) ?? stopWorking();
      inWorld = [];
      return "Your world is the real city again, as it is right now.";
    }
    if (name === "dream") {
      if (dreams === DREAMS_PER_AGENT) return "You have lived all the evenings you get. Call finish.";
      await tell(ctx, job, `Living tonight for the ${NTH[dreams] ?? "next"} time`);
      const lived = await live(ctx, job, []);
      dreams++;
      if (lived.best) best = inWorld;
      return `${describe(lived.evening)} ${lived.best ? "This is your best evening so far." : "An earlier evening was better."} ${DREAMS_PER_AGENT - dreams} evenings left.`;
    }
    if (!tools.some((tool) => tool.function.name === name) || !TOOLS[name]) return `There is no tool called ${name}.`;
    const args = readArgs(name, json);
    if (!args) return `Those are not valid arguments for ${name}.`;
    const next = withPull(inWorld, { name, args });
    const { budget } = job.wish;
    if (budget !== null && hiringCost(next, job.minute) > budget) return `That goes over the ${budget} coins the visitor wants to spend on hiring.`;
    const { ok, says } = await pull(ctx, job, { name, args });
    if (ok) inWorld = next;
    return says;
  }
}

/** What a model sends is text from outside. Only the lever's own arguments get through, never `city`, `visitor` or `world`. */
function readArgs(name: string, json: string): Pull["args"] | null {
  try {
    const given: unknown = JSON.parse(json || "{}");
    const allowed = LEVERS.find((lever) => lever.name === name)!.args;
    if (!given || typeof given !== "object" || Array.isArray(given)) return null;
    return Object.entries(given).every(([key, value]) => Object.hasOwn(allowed, key) && (typeof value === "string" || typeof value === "number"))
      ? given as Pull["args"] : null;
  } catch {
    return null;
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
