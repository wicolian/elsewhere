import { EVENING_ENDS, LAST_ORDERS, MIN_PER_REAL_MS, newCity, run, stats, STORYLINE } from "market-sim";
import type { IsleId } from "market-sim";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { checkVisitor, cityOf, refuse } from "./access";
import { bare, forgetOldOrders, justFinished, load, saveTime } from "./city";
import { internalMutation, mutation, query } from "./elsewhere";
import { STORM_NEWS } from "./news";
import { CATCH_UP_MIN, CITIES_AWAKE, limiter, TICK_MS, WATCH_MS } from "./limits";

const STEP_MIN = TICK_MS * MIN_PER_REAL_MS;
/** The next step is worked out this long before the screens need it. */
const LEAD_MS = 1_500;

/** Make a city, or come back to the one whose evening is still going. */
export const start = mutation({
  args: { visitor: v.string(), fresh: v.optional(v.boolean()) },
  returns: v.id("cities"),
  handler: async (ctx, { visitor, fresh }) => {
    checkVisitor(visitor);
    const last = await ctx.db.query("cities").withIndex("by_visitor", (q) => q.eq("visitor", visitor)).order("desc").first();
    if (last && !fresh && last.minute < EVENING_ENDS) return last._id;

    const awake = await ctx.db.query("cities").withIndex("by_awake", (q) => q.eq("awake", true)).take(CITIES_AWAKE);
    if (awake.length === CITIES_AWAKE) refuse("The market is full right now. Try again in a few minutes.");
    if (!(await limiter.limit(ctx, "cityPerVisitor", { key: visitor })).ok) refuse("That is a lot of new cities. Try again in an hour.");
    if (!(await limiter.limit(ctx, "cityPerDay")).ok) refuse("The market has opened as many cities as it can today. Try again tomorrow.");

    const seed = Math.floor(Math.random() * 1e9);
    const { city: { minute, cash, storm, tally }, rules, riders, stalls, links } = newCity(seed);
    const { batch, pick, ...byIsle } = rules;
    const city = await ctx.db.insert("cities",
      { visitor, seed, minute, cash, storm, tally, stormAt: STORYLINE.stormAt!, realAt: ctx.now(), awake: false });
    for (const isle of Object.keys(byIsle.fee) as IsleId[])
      await ctx.db.insert("isles", { city, isle, fee: byIsle.fee[isle], promise: byIsle.promise[isle], pausedUntil: byIsle.pausedUntil[isle], patience: byIsle.patience[isle] });
    await ctx.db.insert("dispatch", { city, batch, pick });
    for (const row of riders) await ctx.db.insert("riders", { city, ...row });
    for (const row of stalls) await ctx.db.insert("stalls", { city, ...row });
    for (const row of links) await ctx.db.insert("links", { city, ...row });
    await ctx.db.insert("curve", { city, stats: stats(newCity(seed)) });
    return city;
  },
});

/** Everything the map and the numbers need. Pass a world to see that world's city instead. */
export const view = query({
  args: { city: v.id("cities") },
  handler: async (ctx, args) => {
    const row = await cityOf(ctx, args.city);
    const { state } = await load(ctx, row);
    const notes = await ctx.db.query("notes").withIndex("by_city", (q) => q.eq("city", row._id)).order("desc").take(12);
    const messages = await ctx.db.query("messages").withIndex("by_city", (q) => q.eq("city", row._id)).order("desc").take(20);
    const curve = await ctx.db.query("curve").withIndex("by_city", (q) => q.eq("city", row._id)).collect();
    return {
      id: row._id, minute: row.minute, realAt: row.realAt,
      awake: row.awake && !ctx.world, cash: state.city.cash, storm: row.storm,
      riders: state.riders, orders: [...state.orders, ...await justFinished(ctx, row)], stalls: state.stalls,
      links: state.links, rules: state.rules, stats: stats(state), curve: curve.map((point) => point.stats),
      notes: notes.map((row) => bare(row)), messages: messages.map((row) => bare(row)),
    };
  },
});

/** A browser says this every 20 seconds or so. The evening goes on only while somebody does. */
export const here = mutation({
  args: { city: v.id("cities"), visitor: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    checkVisitor(args.visitor);
    if (ctx.world) refuse("Only the real city can be watched live.");
    const row = await cityOf(ctx, args.city);
    const until = ctx.now() + WATCH_MS;
    const seen = await ctx.db.query("presence").withIndex("by_city", (q) => q.eq("city", row._id)).first();
    // Several people may be watching. One row is enough, and it moves only when it matters.
    if (!seen) await ctx.db.insert("presence", { city: row._id, until });
    else if (seen.until < until - 5_000) await ctx.db.patch("presence", seen._id, { until });
    if (!row.awake && row.minute < EVENING_ENDS) await wake(ctx, row);
    return null;
  },
});

async function wake(ctx: Pick<MutationCtx, "db" | "scheduler"> & { now(): number }, row: Doc<"cities">) {
  const away = (ctx.now() - row.realAt) * MIN_PER_REAL_MS;
  // A short nap is caught up in one go. After a longer one the evening simply carries on where it stopped.
  const realAt = away > CATCH_UP_MIN || row.minute === 0 ? ctx.now() : row.realAt;
  await ctx.db.patch("cities", row._id, { awake: true, realAt });
  await ctx.scheduler.runAfter(0, internal.cities.tick, { city: row._id, realAt });
}

/** One step of the evening. `realAt` names the step this tick follows, so a second chain of ticks dies at once. */
export const tick = internalMutation({
  args: { city: v.id("cities"), realAt: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const row = await ctx.db.get("cities", args.city);
    if (!row?.awake || row.realAt !== args.realAt) return null;
    const now = ctx.now();
    const watch = await ctx.db.query("presence").withIndex("by_city", (q) => q.eq("city", row._id)).first();
    if (row.minute >= EVENING_ENDS || !watch || watch.until < now) {
      await ctx.db.patch("cities", row._id, { awake: false });
      return null;
    }
    // Normally one step. More when the server fell behind.
    const behind = Math.max(0, Math.min(CATCH_UP_MIN, Math.floor((now - row.realAt) * MIN_PER_REAL_MS)));
    const until = Math.min(EVENING_ENDS, row.minute + behind + STEP_MIN);
    const realAt = row.realAt + (until - row.minute) / MIN_PER_REAL_MS;

    const before = await load(ctx, row);
    const { state, trace } = run(before.state, { until, seed: row.seed, storyline: { stormAt: row.stormAt }, trace: true });
    await saveTime(ctx, before, state, { realAt, awake: true });
    await forgetOldOrders(ctx, row._id, until);
    for (const point of trace!.curve) if (point.minute % 5 === 0) await ctx.db.insert("curve", { city: row._id, stats: point });
    await tellTheNews(ctx, row, state.city.storm);
    await ctx.scheduler.runAt(Math.max(now, realAt - LEAD_MS), internal.cities.tick, { city: row._id, realAt });
    return null;
  },
});

export const note = internalMutation({
  args: { city: v.id("cities"), text: v.string() },
  returns: v.null(),
  handler: async (ctx, { city, text }) => {
    const row = await ctx.db.get("cities", city);
    if (row) await ctx.db.insert("notes", { city, at: row.minute, text });
    return null;
  },
});

async function tellTheNews(ctx: Pick<MutationCtx, "db">, before: Doc<"cities">, storm: Doc<"cities">["storm"]) {
  const say = (at: number, text: string) => ctx.db.insert("notes", { city: before._id, at, text });
  if (storm && !before.storm) await say(storm.from, STORM_NEWS);
  if (storm && before.minute < storm.until && storm.until <= EVENING_ENDS && before.minute + STEP_MIN >= storm.until)
    await say(storm.until, "The storm has passed.");
  if (before.minute < LAST_ORDERS && before.minute + STEP_MIN >= LAST_ORDERS) await say(LAST_ORDERS, "Last orders are in.");
}
