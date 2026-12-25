import { breakBridge as snap } from "market-sim";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { owned, refuse } from "./access";
import { load, save } from "./city";
import { mutation } from "./elsewhere";
import { STORM_NEWS } from "./news";

/** Bring the storm early. */
export const breakBridge = mutation({
  args: { city: v.id("cities"), visitor: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const row = await owned(ctx, args.city, args.visitor);
    if (row.storm) refuse("The storm is already here.");
    const before = await load(ctx, row, ["links"]);
    const after = snap(before.state);
    await save(ctx, before, after);
    await ctx.db.patch("cities", row._id, { storm: after.city.storm });
    if (ctx.world) return null;
    await ctx.db.insert("notes", { city: row._id, at: row.minute, text: STORM_NEWS });
    // Do not wait for the next step: the riders on the bridge should turn round now.
    if (row.awake) await ctx.scheduler.runAfter(0, internal.cities.tick, { city: row._id, realAt: row.realAt });
    return null;
  },
});
