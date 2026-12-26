// Something goes wrong. That ends the open plans first, so nothing here has to work inside one.
// elsewhere-ignore-file: the plans of a day are closed first
import { applyShock, SAMPLES } from "day-rules";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { env, mutation } from "./_generated/server";
import { enter, key, refuse } from "./access";
import { openAsk } from "./desk";
import { stopAsk } from "./agents/copies";
import { listen } from "./words/read";
import { load, save } from "./rows";

/** One of the things that can go wrong with a sample day, ready to use. */
export const sample = mutation({
  args: { day: v.id("days"), ...key, shock: v.string() },
  returns: v.string(),
  handler: async (ctx, { day: id, shock: which, ...who }) => {
    const { day } = await enter(ctx, id, who, "change");
    const shock =
      SAMPLES.find((one) => one.key === day.sample)?.shocks.find((one) => one.key === which) ??
      refuse("That cannot happen on this day.");
    if (day.shocks.includes(which)) refuse("That has happened already.");
    // Plans for the day as it was a minute ago are of no use to anybody.
    const ask = await openAsk(ctx, day._id);
    if (ask) await stopAsk(ctx, ask);
    const before = await load(ctx, day);
    await save(ctx, day, before, applyShock(before, shock));
    await ctx.db.patch("days", day._id, { shocks: [...day.shocks, which] });
    if (env.AGENT_MODEL) await ctx.scheduler.runAfter(0, internal.think.warmUp, {});
    return shock.says;
  },
});

/** Something went wrong, in your own words. */
export const tell = mutation({
  /** `answers`: the question on the screen that this is an answer to. */
  args: { day: v.id("days"), ...key, text: v.string(), answers: v.optional(v.string()) },
  returns: v.null(),
  handler: (ctx, { day: id, text, answers, ...who }) => listen(ctx, id, who, text, "trouble", answers),
});
