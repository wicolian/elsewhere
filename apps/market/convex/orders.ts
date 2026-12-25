import { clock, HOME_BY_ID, ISLES, LAST_ORDERS, makeOrder, PLOT_BY_ID } from "market-sim";
import { v } from "convex/values";
import { checkVisitor, cityOf, refuse } from "./access";
import { load } from "./city";
import { mutation } from "./elsewhere";
import { limiter } from "./limits";

/** Anyone watching a city may order dinner in it. Pretend money. */
export const place = mutation({
  args: { city: v.id("cities"), visitor: v.string(), stall: v.string(), home: v.string() },
  returns: v.string(),
  handler: async (ctx, args) => {
    checkVisitor(args.visitor);
    if (ctx.world) refuse("Orders are for the real city.");
    const row = await cityOf(ctx, args.city);
    if (row.minute > LAST_ORDERS) refuse(`Last orders were at ${clock(LAST_ORDERS)}.`);
    const { state } = await load(ctx, row, ["orders", "stalls"]);
    const stall = state.stalls.find((one) => one.key === args.stall && one.open) ?? refuse("That stall is not open.");
    const isle = (HOME_BY_ID.get(args.home) ?? refuse("Nobody lives there.")).isle;
    if (stall.popup && PLOT_BY_ID.get(stall.plot)!.isle !== isle) refuse(`${stall.name} cooks only for its own isle.`);
    if (state.rules.pausedUntil[isle] > row.minute) refuse(`${ISLES[isle].name} takes no new orders until ${clock(state.rules.pausedUntil[isle])}.`);
    for (const [name, key] of [["orderPerVisitor", args.visitor], ["orderPerCity", row._id]] as const)
      if (!(await limiter.limit(ctx, name, { key })).ok) refuse("The stalls are catching up with your orders. Wait a minute.");

    const key = `v${ctx.now()}.${state.orders.length}`;
    await ctx.db.insert("orders", { city: row._id, ...makeOrder(state, { key, stall, home: args.home, minute: row.minute, visitor: true }) });
    return key;
  },
});
