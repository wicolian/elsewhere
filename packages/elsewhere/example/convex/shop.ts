import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, internalMutation, mutation, query } from "./elsewhere";

// Ordinary app code. Nothing here knows about worlds, and all of it runs in one.

export const zone = query({
  args: { zone: v.number() },
  handler: (ctx, { zone }) =>
    ctx.db
      .query("couriers")
      .withIndex("by_zone", (q) => q.eq("zone", zone))
      .collect(),
});

export const quietest = query({
  args: { zone: v.number(), count: v.number() },
  handler: (ctx, { zone, count }) =>
    ctx.db
      .query("couriers")
      .withIndex("by_zone", (q) => q.eq("zone", zone))
      .take(count),
});

/** It says what it returns, and Convex holds it to that. */
export const count = query({
  args: { zone: v.number() },
  returns: v.object({ couriers: v.number() }),
  handler: async (ctx, { zone }) => ({
    couriers: (
      await ctx.db
        .query("couriers")
        .withIndex("by_zone", (q) => q.eq("zone", zone))
        .collect()
    ).length,
  }),
});

export const roster = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: (ctx, { paginationOpts }) => ctx.db.query("couriers").order("desc").paginate(paginationOpts),
});

export const orders = query({ args: {}, handler: (ctx) => ctx.db.query("orders").collect() });
export const outbox = query({ args: {}, handler: (ctx) => ctx.db.query("outbox").collect() });

export const setLoad = mutation({
  args: { courier: v.id("couriers"), load: v.number() },
  handler: async (ctx, { courier, load }) => {
    await ctx.db.patch(courier, { load });
  },
});

/** One more order for this courier. It counts on from what is there. */
export const addLoad = mutation({
  args: { courier: v.id("couriers") },
  handler: async (ctx, { courier }) => {
    const { load } = (await ctx.db.get(courier))!;
    await ctx.db.patch(courier, { load: load + 1 });
  },
});

/** The busiest courier of a zone hands one order to the quietest. */
export const balance = mutation({
  args: { zone: v.number() },
  handler: async (ctx, { zone }) => {
    const couriers = await ctx.db
      .query("couriers")
      .withIndex("by_zone", (q) => q.eq("zone", zone))
      .collect();
    const [quietest, busiest] = [couriers.at(0), couriers.at(-1)];
    if (!quietest || !busiest || quietest === busiest) return;
    await ctx.db.patch(quietest._id, { load: quietest.load + 1 });
    await ctx.db.patch(busiest._id, { load: busiest.load - 1 });
  },
});

/** Give an order to the quietest courier of a zone. It looks at couriers, and changes only the order. */
export const assign = mutation({
  args: { order: v.id("orders"), zone: v.number() },
  handler: async (ctx, { order, zone }): Promise<Id<"couriers"> | null> => {
    const [quietest] = await ctx.runQuery(api.shop.quietest, { zone, count: 1 });
    await ctx.db.patch(order, { courier: quietest?._id ?? null });
    return quietest?._id ?? null;
  },
});

export const rename = mutation({
  args: { courier: v.id("couriers"), name: v.string() },
  handler: async (ctx, { courier, name }) => {
    await ctx.db.patch("couriers", courier, { name });
  },
});

export const letGo = mutation({
  args: { courier: v.id("couriers") },
  handler: async (ctx, { courier }) => {
    await ctx.db.delete(courier);
  },
});

/** Hire someone and hand them a new order. Two new rows, one pointing at the other. */
export const hire = mutation({
  args: { name: v.string(), zone: v.number(), dish: v.string() },
  handler: async (ctx, { name, zone, dish }) => {
    const courier = await ctx.db.insert("couriers", { name, zone, load: 1 });
    const order = await ctx.db.insert("orders", {
      dish,
      courier,
      status: "out",
      placedAt: ctx.now(),
      together: [],
    });
    return { courier, order };
  },
});

/** Two orders that point at each other. */
export const placeTogether = mutation({
  args: { dishes: v.array(v.string()) },
  handler: async (ctx, { dishes }) => {
    const order = { courier: null, status: "cooking" as const, placedAt: ctx.now(), together: [] };
    const ids = [];
    for (const dish of dishes) ids.push(await ctx.db.insert("orders", { ...order, dish }));
    for (const id of ids) await ctx.db.patch(id, { together: ids.filter((other) => other !== id) });
    return ids;
  },
});

/** An order that is out after ten minutes and done after twenty, on whatever clock it was placed. */
export const place = mutation({
  args: { dish: v.string() },
  handler: async (ctx, { dish }) => {
    const order = await ctx.db.insert("orders", {
      dish,
      courier: null,
      status: "cooking",
      placedAt: ctx.now(),
      together: [],
    });
    const reminder = await ctx.scheduler.runAfter(10 * MINUTE, internal.shop.moveOn, { order });
    await ctx.db.patch(order, { reminder });
    return order;
  },
});

/** How the next step of an order stands, or null if there is none. */
export const reminder = query({
  args: { order: v.id("orders") },
  handler: async (ctx, { order }) => {
    const job = (await ctx.db.get(order))?.reminder;
    return job ? ((await ctx.db.system.get("_scheduled_functions", job))?.state.kind ?? null) : null;
  },
});

export const moveOn = internalMutation({
  args: { order: v.id("orders") },
  handler: async (ctx, { order }) => {
    const row = await ctx.db.get(order);
    if (row?.status === "cooking") {
      const reminder = await ctx.scheduler.runAfter(10 * MINUTE, internal.shop.moveOn, { order });
      await ctx.db.patch(order, { status: "out", reminder });
    } else if (row?.status === "out") await ctx.db.patch(order, { status: "done", reminder: undefined });
  },
});

/** Cancelling tells the customer, and that is something nobody can take back. */
export const cancel = mutation({
  args: { order: v.id("orders"), customer: v.string() },
  handler: async (ctx, { order, customer }) => {
    const row = await ctx.db.get(order);
    if (row?.reminder) await ctx.scheduler.cancel(row.reminder);
    await ctx.db.patch(order, { status: "cancelled", reminder: undefined });
    await ctx.effect("text", {
      label: `Tell ${customer} their ${row?.dish} is cancelled`,
      payload: { to: customer, text: `Sorry, no ${row?.dish} tonight.`, order },
      run: internal.shop.send,
    });
  },
});

/** A text at closing time. In a world it is held, like any other text. */
export const remind = mutation({
  args: { order: v.id("orders"), customer: v.string(), at: v.number() },
  handler: async (ctx, { order, customer, at }) => {
    await ctx.scheduler.runAt(at, internal.shop.send, { to: customer, text: "We close soon.", order });
  },
});

const message = { to: v.string(), text: v.string(), order: v.id("orders") };

/** Stands in for a text message service. */
export const send = internalAction({
  args: message,
  handler: async (ctx, args) => {
    await ctx.runMutation(internal.shop.delivered, args);
  },
});

export const delivered = internalMutation({
  args: message,
  handler: async (ctx, args) => {
    await ctx.db.insert("outbox", args);
  },
});

const MINUTE = 60 * 1000;
