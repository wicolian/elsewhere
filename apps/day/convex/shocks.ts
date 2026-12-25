// Something goes wrong. That ends the open plans first, so nothing here has to work inside one.
import { applyShock, SAMPLES } from "day-rules";
import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { enter, key, refuse } from "./access";
import { openAsk, stopAsk } from "./desk";
import { load, save } from "./rows";

/** One of the things that can go wrong with a sample day, ready to use. */
export const sample = mutation({
  args: { day: v.id("days"), ...key, shock: v.string() },
  returns: v.string(),
  handler: async (ctx, { day: id, shock: which, ...who }) => {
    const { day } = await enter(ctx, id, who, "change");
    const shock = SAMPLES.find((one) => one.key === day.sample)?.shocks.find((one) => one.key === which) ?? refuse("That cannot happen on this day.");
    if (day.shocks.includes(which)) refuse("That has happened already.");
    // Plans for the day as it was a minute ago are of no use to anybody.
    const ask = await openAsk(ctx, day._id);
    if (ask) await stopAsk(ctx, ask);
    const before = await load(ctx, day);
    await save(ctx, day, before, applyShock(before, shock));
    await ctx.db.patch("days", day._id, { shocks: [...day.shocks, which] });
    return shock.says;
  },
});
