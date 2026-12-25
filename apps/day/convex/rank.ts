// When all eight are done: whoever made the same day as somebody else gets another go, and then the best comes first.
import { further, promise } from "day-rules";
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

/**
 * Send whoever has the same day as somebody else back to work, when there is a way to go further with what the name of their
 * plan says. Says whether anybody went. The others agree: a day with few ways out gets fewer than eight plans, and not one
 * that is only different.
 */
export async function partTwins(ctx: MutationCtx, ask: Doc<"asks">, agents: Agent[], real: Day) {
  const made = await Promise.all(
    agents
      .filter(({ outcome }) => outcome)
      .map(async (agent) => ({
        agent,
        shape: agent.outcome!.shape,
        day: (await ctx.runQuery(internal.crew.dayIn, { world: agent.world, day: agent.day })) as Day,
      })),
  );
  // One of them keeps the day they share: whoever wants to tell the fewest people, or else the last who finds nothing better.
  const order = made.toSorted((a, b) => +isQuiet(a.agent) - +isQuiet(b.agent));
  let toThink = 0,
    toRules = 0;
  for (const one of order) {
    const { agent, shape } = one;
    if (agent.again > 1 || !made.some((other) => other !== one && other.shape === shape)) continue;
    const way = further(
      real,
      temperOf(agent),
      made.map(({ day }) => day),
    );
    if (!way) continue;
    [one.day, one.shape] = [way.day, shapeOf(way.day)];
    const todo = way.pulls as Pull[];
    if (agent.again === 0 && agent.mode === "ai" && (await canPay(ctx))) {
      await startOver(ctx, agent, { mode: "ai", todo });
      toThink++;
    } else {
      const lease = await startOver(ctx, agent, { mode: "rules", todo });
      await ctx.scheduler.runAfter(0, internal.crew.step, { agent: agent._id, lease });
      toRules++;
    }
  }
  if (toThink) await ctx.scheduler.runAfter(0, internal.think.work, { ask: ask._id });
  return toThink + toRules > 0;
}
const isQuiet = (agent: Agent) => temperOf(agent).key === "quiet";

const canPay = async (ctx: MutationCtx) =>
  (await limiter.limit(ctx, "modelSpend", { count: SPEND_PER_RUN })).ok;

/** A new copy and a new lease for an agent whose plan was no use. For a model `todo` is a way it may take, and for the rules it is the plan. */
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
