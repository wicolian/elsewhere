"use node";
// One of the three agents, with a model behind it. It runs on Mastra, and it runs inside its copy: this whole action does.
import { Agent } from "@mastra/core/agent";
import { noopLogger } from "@mastra/core/logger";
import { createTool } from "@mastra/core/tools";
import { v } from "convex/values";
import { api, internal } from "../_generated/api";
import { internalAction } from "../elsewhere";
import { SHOP_ROUNDS, SHOP_THINK_MS, SPEND_PER_JOB, TOKENS_PER_REPLY } from "../limits";
import { report } from "../report";
import { costOf, howWeAsk, theModel } from "../think";
import { instructions, tell } from "./brief";
import { refusalOf } from "./crew";
import { TOOLS } from "./tools";

export const work = internalAction({
  args: { visitor: v.string(), index: v.number(), says: v.string() },
  handler: async (ctx, { visitor, index, says }) => {
    const world = ctx.world!.id;
    const end = { said: null as string | null, spent: 0 };
    try {
      const model = await theModel();
      if (!model) throw new Error("There is no model to ask");
      end.spent = SPEND_PER_JOB; // until we know better
      let isOver = false;
      // #region agent
      // Every call goes to the shop's own mutation. It lands in the copy, because this action runs in it.
      const tools = Object.entries(TOOLS).map(([id, { says, args, run }]) =>
        createTool({
          id,
          description: says,
          inputSchema: args,
          execute: async (given) => {
            const told = args.parse(given);
            try {
              const says = await ctx.runMutation(run, { ...told, visitor });
              const call = { tool: id, args: told, says };
              isOver = !(await ctx.runMutation(internal.shop.crew.did, { world, call }));
              return says;
            } catch (error) {
              return refusalOf(error); // the shop said no, and the agent hears why
            }
          },
        }),
      );
      const agent = new Agent({
        id: "shopkeeper",
        name: "Shopkeeper",
        instructions: instructions(index),
        model,
        tools: Object.fromEntries(tools.map((tool) => [tool.id, tool])),
      });
      const customers = await ctx.runQuery(api.shop.counter.view, { visitor });
      // #endregion
      agent.__setLogger(noopLogger);
      const { text, steps, totalUsage } = await agent.generate(tell(says, customers, ctx.now()), {
        maxSteps: SHOP_ROUNDS,
        stopWhen: () => isOver,
        toolCallConcurrency: 1,
        modelSettings: { maxOutputTokens: TOKENS_PER_REPLY },
        abortSignal: AbortSignal.timeout(SHOP_THINK_MS),
        ...howWeAsk(model),
      });
      end.said = (steps.at(-1)?.text ?? text).trim() || null; // what it says at the end, not on the way
      end.spent = Math.min(costOf(await totalUsage), SPEND_PER_JOB);
    } catch (error) {
      console.warn(`An agent of a shop stopped: ${error instanceof Error ? error.name : "unknown error"}`);
      await report("shop.think", error);
    }
    await ctx.runMutation(internal.shop.crew.done, { world, ...end });
  },
});
