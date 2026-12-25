import { v } from "convex/values";
import { api } from "./_generated/api";
import { action } from "./elsewhere";

/** Calls somebody outside, and then does something here. */
export const call = action({
  args: { url: v.string(), method: v.string(), dish: v.string() },
  handler: async (ctx, { url, method, dish }): Promise<string> => {
    const answer = await (await fetch(url, { method })).text();
    await ctx.runMutation(api.shop.place, { dish });
    return answer;
  },
});
