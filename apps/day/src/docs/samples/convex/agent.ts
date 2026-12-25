import { v } from "convex/values";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, mutation, worlds } from "./elsewhere";

const IDEAS = ["Fewest late orders", "Nobody over ten", "Everybody home by nine"];

/** One world for each idea, and one agent in each world. */
export const askAll = mutation({
  args: { zone: v.string() },
  handler: async (ctx, { zone }) => {
    const ids: string[] = [];
    for (const idea of IDEAS) {
      const world = await worlds.open(ctx, { name: idea, ttl: 60 * 60 * 1000 });
      await ctx.scheduler.runAfter(0, internal.agent.think, { zone, idea, world });
      ids.push(world);
    }
    return ids;
  },
});

/** This action runs in its world, so everything it calls does too. */
export const think = internalAction({
  args: { zone: v.string(), idea: v.string() },
  handler: async (ctx, { zone, idea }) => {
    const couriers = await ctx.runQuery(api.shop.couriers, { zone });
    for (const { courier, load } of await askTheModel(idea, couriers)) {
      await ctx.runMutation(api.shop.setLoad, { courier, load });
    }
  },
});

type Move = { courier: Id<"couriers">; load: number };
declare function askTheModel(idea: string, couriers: unknown[]): Promise<Move[]>;
