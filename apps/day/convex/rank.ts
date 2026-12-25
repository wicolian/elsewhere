// When all eight are done: whoever made the same day as somebody else gets another go, and then the best comes first.
import { plan, promise } from "day-rules";
import type { Day } from "day-rules";
import { newToken } from "./access";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import type { Pull } from "./crew";
import { openCopy, temperOf } from "./desk";
import { worlds } from "./elsewhere";
import { limiter, SPEND_PER_RUN } from "./limits";
import { shapeOf } from "./same";

type Agent = Doc<"agents">;

/** Send whoever has the same day as somebody before them back to work. Says whether anybody went. */
export async function partTwins(ctx: MutationCtx, ask: Doc<"asks">, agents: Agent[], real: Day) {
  const taken = new Set<string>();
  const twins = agents.filter(
    ({ outcome }) => outcome && (taken.has(outcome.shape) || !taken.add(outcome.shape)),
  );
  let toThink = 0,
    toRules = 0;
  for (const twin of twins) {
    if (twin.again === 0 && twin.mode === "ai" && (await canPay(ctx))) {
      await startOver(ctx, twin, { mode: "ai", todo: null });
      toThink++;
    } else if (twin.again < 2 && (await differ(ctx, twin, real, taken))) toRules++;
  }
  if (toThink) await ctx.scheduler.runAfter(0, internal.think.work, { ask: ask._id });
  return toThink + toRules > 0;
}

const canPay = async (ctx: MutationCtx) =>
  (await limiter.limit(ctx, "modelSpend", { count: SPEND_PER_RUN })).ok;

/**
 * Somebody has this very day already. When the rules know another one that suits this temper, it becomes that one. When
 * they don't, the two agree: a day with few ways out gets fewer than eight plans, and not one that is only different.
 */
async function differ(ctx: MutationCtx, twin: Agent, real: Day, taken: Set<string>): Promise<boolean> {
  const { pulls, day } = plan(real, temperOf(twin).key);
  const shape = shapeOf(day);
  if (taken.has(shape) || !pulls.length) return false;
  taken.add(shape);
  const lease = await startOver(ctx, twin, { mode: "rules", todo: pulls as Pull[] });
  await ctx.scheduler.runAfter(0, internal.crew.step, { agent: twin._id, lease });
  return true;
}

/** A new copy and a new lease for an agent whose plan was no use. */
async function startOver(ctx: MutationCtx, agent: Agent, how: Pick<Agent, "mode" | "todo">): Promise<string> {
  await worlds.discard(ctx, agent.world);
  const lease = newToken();
  await ctx.db.patch("agents", agent._id, {
    ...how,
    lease,
    world: await openCopy(ctx, agent.day, agent.index),
    state: "working",
    again: agent.again + 1,
    outcome: null,
    fixedByRules: agent.fixedByRules || (agent.mode !== "rules" && how.mode === "rules"),
    doing: "Another plan is the same, so making a different one",
  });
  return lease;
}

type Done = Agent & { outcome: NonNullable<Agent["outcome"]> };
const isDone = (agent: Agent): agent is Done => agent.state === "done" && agent.outcome !== null;

/** A day that works comes before one that does not, then what keeps the big thing, then what is true to its name. */
export async function bestFirst(ctx: MutationCtx, agents: Agent[], real: Day | null): Promise<Agent[]> {
  const marked = await Promise.all(
    agents.filter(isDone).map(async (agent) => {
      const { world, day, index, outcome } = agent,
        { problems, measure } = outcome;
      const made: Day | null = real && (await ctx.runQuery(internal.crew.dayIn, { world, day }));
      const isTrue = real && made && promise(temperOf(agent).key, real, made) === null;
      return {
        agent,
        problems: problems.length,
        keptBig: measure.keptBig,
        isTrue: !!isTrue,
        worth: worth(measure),
        index,
      };
    }),
  );
  marked.sort(
    (a, b) =>
      a.problems - b.problems ||
      +b.keptBig - +a.keptBig ||
      +b.isTrue - +a.isTrue ||
      b.worth - a.worth ||
      a.index - b.index,
  );
  return marked.map(({ agent }) => agent);
}

/** How good a day is to whoever lives it, whatever the temper of the agent that made it. */
const worth = ({ kept, moved, dropped, later, asks, slack }: Done["outcome"]["measure"]) =>
  3 * kept - moved - 4 * dropped - 2 * later - 1.5 * asks.length + Math.min(slack, 30) / 15;
