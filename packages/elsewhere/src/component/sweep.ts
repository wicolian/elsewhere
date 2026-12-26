import { v } from "convex/values";
import { internal } from "./_generated/api.js";
import type { Id } from "./_generated/dataModel.js";
import { internalMutation, type MutationCtx, type QueryCtx } from "./_generated/server.js";
import { halfFull } from "../limits.js";
import { drop } from "./big.js";
import { scope } from "./schema.js";
import { ANY_ROW, type Scope } from "./scope.js";

const BATCH = 200;
/** What became of a world can be asked for this long. */
const REMEMBER_MS = 7 * 24 * 60 * 60_000;

/**
 * Throw away what nobody can see any more: history from before every open world that looks back to it, and, if this is a
 * closed world, all its rows and everything it held. Rows can be big, so it stops halfway to Convex's limits and goes on
 * in a new transaction.
 */
export const run = internalMutation({
  args: { scope },
  returns: v.null(),
  handler: async (ctx, { scope }) => {
    for await (const remove of garbage(ctx, scope)) {
      await remove();
      if (await halfFull(ctx)) {
        await ctx.scheduler.runAfter(0, internal.sweep.run, { scope });
        break;
      }
    }
    return null;
  },
});

async function* garbage(ctx: MutationCtx, scope: Scope): AsyncGenerator<() => Promise<void>> {
  const oldest = await oldestEpochInUse(ctx, scope);
  const dead = ctx.db.query("history").withIndex("by_epoch", (q) => q.eq("scope", scope).lt("epoch", oldest));
  for await (const { _id, docId, epoch, before } of dead) {
    yield async () => {
      // Together, or a later write in this epoch would think that the row had been kept.
      const filed = ctx.db
        .query("filed")
        .withIndex("by_doc", (q) => q.eq("scope", scope).eq("docId", docId).eq("epoch", epoch));
      for (const { _id } of await filed.collect()) await ctx.db.delete("filed", _id);
      await drop(ctx, before);
      await ctx.db.delete("history", _id);
    };
  }
  const inBulk = ctx.db
    .query("filed")
    .withIndex("by_doc", (q) => q.eq("scope", scope).eq("docId", ANY_ROW).lt("epoch", oldest));
  for await (const { _id } of inBulk) yield () => ctx.db.delete("filed", _id);

  if (scope === "reality" || (await ctx.db.get("worlds", scope))?.state === "open") return;
  for await (const { _id, doc, base } of ctx.db
    .query("overlay")
    .withIndex("by_table", (q) => q.eq("world", scope))) {
    yield async () => {
      await drop(ctx, doc);
      await drop(ctx, base);
      await ctx.db.delete("overlay", _id);
    };
  }
  for await (const { _id, reads } of ctx.db
    .query("reads")
    .withIndex("by_world", (q) => q.eq("world", scope))) {
    yield async () => {
      await drop(ctx, reads);
      await ctx.db.delete("reads", _id);
    };
  }
  for await (const { _id } of ctx.db.query("held").withIndex("by_world", (q) => q.eq("world", scope))) {
    yield () => ctx.db.delete("held", _id);
  }
}

/** Runs once a day. A world that closed long ago is a row nobody asks for, and an app may open thousands of worlds a day. */
export const forget = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const old = await ctx.db
      .query("worlds")
      .withIndex("by_closed", (q) => q.gt("closedAt", 0).lt("closedAt", Date.now() - REMEMBER_MS))
      .take(BATCH);
    for (const { _id } of old) await ctx.db.delete("worlds", _id);
    if (old.length === BATCH) await ctx.scheduler.runAfter(0, internal.sweep.forget, {});
    return null;
  },
});

/** A refreshed world has moved on, but worlds opened from it before may still look back. So ask all of them. */
async function oldestEpochInUse(ctx: QueryCtx, scope: Scope) {
  let oldest = Infinity;
  if (scope === "reality") {
    // Everybody's worlds look back to reality, so there an index knows the oldest.
    const open = () => ctx.db.query("worlds");
    const first = await open()
      .withIndex("by_since", (q) => q.eq("state", "open").gte("since", 0))
      .first();
    // Worlds without `since` are from before we noted it, and are gone after their `ttl`.
    const unnoted = open().withIndex("by_since", (q) => q.eq("state", "open").eq("since", undefined));
    for await (const { forks } of unnoted) oldest = Math.min(oldest, forks.at(-1)!.epoch);
    return Math.min(oldest, first?.since ?? Infinity);
  }
  const below: Id<"worlds">[] = [scope];
  for (const above of below) {
    const worlds = ctx.db
      .query("worlds")
      .withIndex("by_parent_state", (q) => q.eq("parent", above).eq("state", "open"));
    for await (const { _id, forks } of worlds) {
      oldest = Math.min(oldest, forks.find((fork) => fork.scope === scope)!.epoch);
      below.push(_id);
    }
  }
  return oldest;
}
