"use node";
// One of the eight planners: a Mastra agent whose tools are the levers of `day-rules`. It never sees a world or an id. Every
// tool goes through its own row in `agents`, so whatever it says, it changes its own copy of the day and nothing else.
import { isDeepStrictEqual } from "node:util";
import { Mastra } from "@mastra/core";
import { Agent } from "@mastra/core/agent";
import { createTool } from "@mastra/core/tools";
import type { FunctionReturnType } from "convex/server";
import { LEVERS, TEMPERS, tidied, truer, unkept, untrue, ways } from "day-rules";
import type { Day, Pull as Suggestion, Temper } from "day-rules";
import { internal } from "../_generated/api";
import type { ActionCtx } from "../_generated/server";
import { instructions, tellDay, tellLeftOut, tellMissed, tellUnkept, tellWays } from "../brief";
import type { Pull } from "../crew";
import { DOLLAR, ROUNDS, THINK_MS, TOKENS_PER_REPLY } from "../limits";
import { costOf, howWeAsk } from "../think";
import type { Model } from "../think";
import type { Piece } from "../trace";
import { observed } from "./trace";

type Found = NonNullable<FunctionReturnType<typeof internal.crew.briefs>>;
/** `taken`: the days the others made, for whoever is on a second go. */
export type Brief = Omit<Found, "takenIn"> & { taken: Day[] };
export type Job = Brief["jobs"][number];

/** Lets the model work on its copy until the day works or its turns are over. Returns what that cost, and counts its turns in `so`. */
export async function plan(
  ctx: ActionCtx,
  { day: before, taken }: Brief,
  { agent, lease, temper: key, others }: Job,
  { patience = THINK_MS, name: _, ...model }: Model,
  so: { turns: number },
  its: Piece,
) {
  /** Something our own code finds out, with no model in it. It is timed, because it holds up the other seven. */
  const look = <T>(name: string, act: () => T) => its.piece({ name, op: "day.rules" }, act),
    /** Something it waits for that is neither a model nor a lever. */
    wait = <T>(name: string, act: () => Promise<T>) => its.piece({ name, op: "day.copy" }, act);
  const temper = TEMPERS.find((one) => one.key === key)!,
    who = { "gen_ai.agent.name": key, "gen_ai.conversation.id": agent };
  const pullIn = (pulls: Pull[], isAfresh = false) =>
    ctx.runMutation(internal.crew.tryLevers, { agent, lease, pulls, isAfresh });
  const at = { now: before, works: null as Day | null, isDone: false };
  const pull = perTurn(async (pulls: Pull[]) => {
    const { says, day, works } = await wait("change the copy", () => pullIn(pulls));
    so.turns++;
    if (!day) {
      at.isDone = true;
      return says;
    }
    at.now = day;
    // A copied plan can still work after losing the step that lets a helper go home.
    const lost = so.turns === 1 && others?.help ? omissions(others.help, pulls, day) : [];
    if (so.turns === 1 && others)
      its.note({ "planner.left_out": lost.length, "planner.asked_again": !!lost.length });
    const missed =
      works && !at.works && !others && so.turns < ROUNDS
        ? look("does it keep its word?", () => missing(temper, before, day))
        : null;
    if (works) at.works = day;
    at.isDone = works && !missed && !lost.length;
    if (at.isDone) return says;
    const more = missed ? [missed] : [];
    if (!works || missed) more.push(tellWays(look("what can be done now?", () => ways(before, day, temper))));
    if (lost.length)
      more.push("Unresolved hand-back:", ...lost, "Pull what you left out now, or do something better.");
    return says.map((one, i) => (i === says.length - 1 ? [one, ...more].join("\n") : one));
  });
  const planner = new Agent({
    id: `day-${agent}`,
    name: "Planner",
    instructions: instructions(temper, ROUNDS),
    model,
    tools: tools(pull),
    maxRetries: 2,
  });
  // No log: it quotes what a provider complains about, and that may quote the day.
  const mind = new Mastra({ agents: { planner }, logger: false, ...(await observed(its, who)) }).getAgent(
    "planner",
  );
  const first = look("what can be done?", () => ways(before, before, temper));
  const told = [tellDay(before), tellWays(first), ...(others ? [others.text] : [])];
  const { totalUsage } = await mind.generate(told.join("\n\n"), {
    maxSteps: ROUNDS,
    stopWhen: () => at.isDone,
    toolCallConcurrency: LEVERS.length,
    modelSettings: { maxOutputTokens: TOKENS_PER_REPLY },
    abortSignal: AbortSignal.timeout(patience),
    ...howWeAsk(model),
  });
  const works = at.works;
  const least =
    works && look("what was not needed?", () => tidied(before, works, temper, at.now, others ? taken : []));
  if (least?.length) await wait("tidy the copy", () => pullIn(least as Pull[], true));
  const cost = costOf(await totalUsage);
  its.note({
    "planner.turns": so.turns,
    "planner.works": !!works,
    "planner.tidied": !!least?.length,
    "planner.cost_usd": cost / DOLLAR,
  });
  return cost;
}

/** Order does not matter. An extra or repeated call means the planner chose its own solution. */
function omissions(suggested: Suggestion[], pulls: Pull[], day: Day) {
  const left = [...suggested];
  for (const pull of pulls) {
    const index = left.findIndex((one) => isDeepStrictEqual(one, pull));
    if (index < 0) return [];
    left.splice(index, 1);
  }
  return left.flatMap((step) => tellLeftOut(day, step));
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
