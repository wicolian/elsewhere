// The rules look for a way to mend one copy. With a few wishes that can take longer than the second after which a mutation
// is stopped, and then nobody would ever finish the plan. So it is an action, and `crew.step` only pulls what comes of it.
import { v } from "convex/values";
import { needsPlan, plan } from "day-rules";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import type { Pull } from "./crew";
import { watched } from "./report";

/** `isAfresh`: for the day as it broke, and not for what has become of it in the copy. */
export const look = internalAction({
  args: { agent: v.id("agents"), lease: v.string(), isAfresh: v.boolean() },
  handler: async (ctx, args) => {
    let found: Pull[] = [];
    try {
      const asked = await ctx.runQuery(internal.crew.toMend, args);
      if (!asked) return;
      found = await watched("mend.look", async () =>
        needsPlan(asked.day) ? (plan(asked.seen, asked.temper).pulls as Pull[]) : [],
      );
    } finally {
      // Nothing found is an answer too. Without one, somebody would wait for a plan that never comes.
      await ctx.runMutation(internal.crew.step, { ...args, found });
    }
  },
});
