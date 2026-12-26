"use node";
// Two of the eight planners think on an open model that Hedra runs, next to the six on Convex's AI gateway. So a day is not
// planned by eight copies of one mind, and one provider that is down never takes the whole page with it.
//
// Only on the sample days. What you write about your own day goes to the gateway alone, where nobody may keep it.
import type { ActionCtx } from "../_generated/server";
import { internal } from "../_generated/api";
import type { Model } from "../think";
import type { Brief } from "./planner";

const HEDRA = "https://api.hedra.com/v3";
/** Asking for help and thinking of people are the two where a second opinion shows the most. */
const TEMPERS = new Set(["ask", "people"]);
/** The others are done by then. After this the gateway takes over, or the rules if it had begun. */
const PATIENCE_MS = 12_000;

/** Which model thinks for which planner, apart from the one that thinks for all. Empty without a key, and when the purse of today is empty. */
export async function onHedra(ctx: ActionCtx, { isSample, jobs }: Brief): Promise<Map<string, Model>> {
  // Every call of a Node action has an environment of its own.
  const { HEDRA_API_KEY: apiKey, HEDRA_MODEL: modelId = "deepseek-v4.1-flash-1017-fast" } = process.env;
  const mine = jobs.filter(({ temper }) => TEMPERS.has(temper));
  if (!apiKey || !isSample || !mine.length) return new Map();
  if (!(await ctx.runMutation(internal.crew.mayUseHedra, { runs: mine.length }))) return new Map();
  const model: Model = {
    providerId: "hedra",
    modelId,
    url: HEDRA,
    apiKey,
    name: "DeepSeek on Hedra",
    patience: PATIENCE_MS,
  };
  return new Map(mine.map(({ agent }) => [agent, model]));
}
