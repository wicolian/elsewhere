// Sending a planner back to work, in a new copy.
import { newToken } from "./access";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import type { Again } from "./compare";
import { openCopy } from "./agents/copies";
import { worlds } from "./elsewhere";
import { limiter, SPEND_PER_RUN } from "./limits";

type Agent = Doc<"agents">;

/** Everybody with a better way than the day they made goes again: a model once, and after that the rules. */
export async function sendBack(ctx: MutationCtx, ask: Doc<"asks">, agents: Agent[], ways: Again[]) {
  let isThinking = false;
  for (const { agent: id, pulls: todo, doing, byRules } of ways) {
    const agent = agents.find(({ _id }) => _id === id);
    if (!agent) continue;
    const isAsked = !byRules && agent.again === 0 && agent.mode === "ai" && (await canPay(ctx));
    const mode = isAsked ? "ai" : "rules";
    const lease = await startOver(ctx, agent, { mode, todo, doing });
    if (mode === "ai") isThinking = true;
    else await ctx.scheduler.runAfter(0, internal.crew.step, { agent: id, lease });
  }
  // The action that thought for them the first time sees it by itself, when it is still there.
  if (isThinking && !ask.watched) await ctx.scheduler.runAfter(0, internal.think.work, { ask: ask._id });
}

const canPay = async (ctx: MutationCtx) =>
  (await limiter.limit(ctx, "modelSpend", { count: SPEND_PER_RUN })).ok;

/** A new copy and a new lease for an agent whose plan was no use. For a model `todo` is a way it may take, and for the rules it is the plan. */
async function startOver(
  ctx: MutationCtx,
  agent: Agent,
  how: Pick<Agent, "mode" | "todo" | "doing">,
): Promise<string> {
  await worlds.discard(ctx, agent.world);
  const ask = await ctx.db.get("asks", agent.ask);
  const lease = newToken();
  await ctx.db.patch("agents", agent._id, {
    ...how,
    lease,
    world: await openCopy(ctx, agent.day, agent.index, ask?.life),
    state: "working",
    again: agent.again + 1,
    outcome: null,
    by: undefined,
    begun: undefined,
    fixedByRules: agent.fixedByRules || (agent.mode !== "rules" && how.mode === "rules"),
  });
  return lease;
}
