// After a quiet spell the first call to a model waits ten seconds for its code to be loaded. Nobody who comes here should be
// that first one, so the code is kept loaded. Never right before the real work: that would take the seat it is about to need.
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { env, internalMutation } from "./_generated/server";

/** They run side by side, so each keeps a place of its own: one to read the words, one to plan, two for Dad, and one for the next visitor. */
export const keep = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    if (env.READER_MODEL)
      for (let seat = 0; seat < 2; seat++) await ctx.scheduler.runAfter(0, internal.words.careful.warm, {});
    if (env.AGENT_MODEL) {
      await ctx.scheduler.runAfter(0, internal.think.warmUp, {});
      for (let seat = 0; seat < 2; seat++) await ctx.scheduler.runAfter(0, internal.weekend.mouth.warmUp, {});
    }
    return null;
  },
});
