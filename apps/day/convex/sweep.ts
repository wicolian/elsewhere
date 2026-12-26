// Nothing here is kept for longer than somebody wants it. A day without an account goes 48 hours after the last visit.
// elsewhere-ignore-file: what is deleted here must not live on in the memory of somebody's plan
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { agentsOf, isOpen, openAsk } from "./desk";
import { stopAsk } from "./agents/copies";
import { DAY_LIFE_MS } from "./limits";
import { endPhones } from "./phone/phones";
import { stopFollowing } from "./google/following";
import { cutOff } from "./google/services";
import { leaveAll } from "./team/real";

const BATCH = 200;
/** Everything that hangs on a day. A new table goes in here, and the test that counts rows fails until it does. A phone has a line to hand back first. */
const TABLES = [
  "people",
  "things",
  "blocks",
  "letters",
  "visits",
  "agents",
  "asks",
  "replies",
  "readings",
  "films",
  "events",
] as const;

/** Clears away what belonged to a day that is gone, a batch at a time. */
export const wipe = internalMutation({
  args: { day: v.id("days") },
  handler: async (ctx, { day }) => {
    let left = BATCH;
    for (const table of TABLES) {
      const rows = await ctx.db
        .query(table)
        .withIndex("by_day", (q) => q.eq("day", day))
        .take(left);
      for (const row of rows) {
        if ("file" in row && row.file) await ctx.storage.delete(row.file);
        await ctx.db.delete(row._id);
      }
      left -= rows.length;
      if (left === 0) return void (await ctx.scheduler.runAfter(0, internal.sweep.wipe, { day }));
    }
  },
});

/** Delete a day now. No link opens it from here on, and what belonged to it follows in batches. */
export async function drop(ctx: MutationCtx, day: Id<"days">) {
  const ask = await openAsk(ctx, day);
  if (ask) await stopAsk(ctx, ask);
  await endPhones(ctx, day, "Your day is deleted, and your number with it. Goodbye.");
  if (await ctx.db.get("days", day)) await ctx.db.delete("days", day);
  await ctx.scheduler.runAfter(0, internal.sweep.wipe, { day });
}

/** Only the plans asked for last are still looked at. A day in an account has no end, so the ones before go here. */
export const oldAsks = internalMutation({
  args: { day: v.id("days") },
  handler: async (ctx, { day }) => {
    const [, ...old] = await ctx.db
      .query("asks")
      .withIndex("by_day", (q) => q.eq("day", day))
      .order("desc")
      .collect();
    for (const ask of old) {
      if (isOpen(ask)) continue;
      for (const { _id } of await agentsOf(ctx, ask._id)) await ctx.db.delete("agents", _id);
      await ctx.db.delete("asks", ask._id);
    }
  },
});

/** An account is closed. Whatever it makes after that moment is a new start, and stays. */
export const close = internalMutation({
  args: { account: v.string(), before: v.number() },
  handler: async (ctx, args) => {
    const days = await ctx.db
      .query("days")
      .withIndex("by_account", (q) => q.eq("account", args.account).lte("_creationTime", args.before))
      .take(10);
    for (const { _id } of days) await drop(ctx, _id);
    await leaveAll(ctx, args.account, args.before);
    const people = await ctx.db
      .query("contacts")
      .withIndex("by_account", (q) => q.eq("account", args.account).lte("_creationTime", args.before))
      .take(BATCH);
    for (const { _id } of people) await ctx.db.delete("contacts", _id);
    const service = await ctx.db
      .query("services")
      .withIndex("by_account", (q) => q.eq("account", args.account).lte("_creationTime", args.before))
      .unique();
    if (service) {
      await stopFollowing(ctx, args.account);
      await cutOff(ctx, service.calendar, service.mail);
      await ctx.db.delete("services", service._id);
    }
    if (days.length || people.length) await ctx.scheduler.runAfter(0, internal.sweep.close, args);
  },
});

/** Runs every hour. */
export const run = internalMutation({
  args: {},
  handler: async (ctx) => {
    const visit = await ctx.db
      .query("visits")
      .withIndex("by_at", (q) => q.lt("at", Date.now() - DAY_LIFE_MS))
      .first();
    if (!visit) return;
    await drop(ctx, visit.day);
    await ctx.db.delete("visits", visit._id);
    await ctx.scheduler.runAfter(0, internal.sweep.run, {});
  },
});
