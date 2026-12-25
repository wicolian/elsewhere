import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel.js";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server.js";
import { held as fields } from "./schema.js";
import { openWorld } from "./scope.js";

const held = v.object({ id: v.id("held"), ...fields });
const shown = ({ _id: id, _creationTime, world, ...row }: Doc<"held">) => ({ id, ...row });

const heldIn = (ctx: QueryCtx, world: Id<"worlds">) =>
  ctx.db.query("held").withIndex("by_world", (q) => q.eq("world", world)).collect();

export const hold = mutation({
  args: { world: v.id("worlds"), ...fields },
  returns: v.null(),
  handler: async (ctx, args) => {
    await openWorld(ctx, args.world);
    await ctx.db.insert("held", args);
    return null;
  },
});

/** What this world itself is holding, in the order it was made. */
export const list = query({
  args: { world: v.id("worlds") },
  returns: v.array(held),
  handler: async (ctx, { world }) => {
    await openWorld(ctx, world);
    return (await heldIn(ctx, world)).filter((row) => !row.inherited).map(shown);
  },
});

/** Cancel a job. One that was scheduled before this world opened is only cancelled if the world merges. */
export const cancel = mutation({
  args: { world: v.id("worlds"), ticket: v.string() },
  returns: v.null(),
  handler: async (ctx, { world, ticket }) => {
    const { clock } = await openWorld(ctx, world);
    await cancelIn(ctx, world, ticket, clock);
    return null;
  },
});

async function cancelIn(ctx: MutationCtx, world: Id<"worlds">, ticket: string, at: number) {
  const job = await ctx.db
    .query("held")
    .withIndex("by_ticket", (q) => q.eq("world", world).eq("ticket", ticket))
    .unique();
  if (job?.run === null) return;
  if (job) await ctx.db.delete("held", job._id);
  if (!job) {
    await ctx.db.insert("held", {
      world, ticket, at,
      kind: "cancel",
      label: "Cancel a scheduled job",
      payload: null,
      run: null,
      due: false,
      inherited: false,
    });
  }
}

/** Take the next job due by `to` and move the clock to its time. With none left, the clock lands on `to`. */
export const next = mutation({
  args: { world: v.id("worlds"), to: v.number() },
  returns: v.union(held, v.null()),
  handler: async (ctx, { world, to }) => {
    const { clock } = await openWorld(ctx, world);
    const job = await ctx.db
      .query("held")
      .withIndex("by_due", (q) => q.eq("world", world).eq("due", true).lte("at", to))
      .first();
    await ctx.db.patch("worlds", world, { clock: Math.max(clock, job ? job.at : to) });
    if (!job) return null;
    await ctx.db.delete("held", job._id);
    return shown(job);
  },
});

/**
 * A world merges into the world it was opened from: what it held is held there now. Returns how many that was.
 * A parent job that ran or was cancelled in the child is gone from the child, so it goes from the parent too.
 */
export const move = mutation({
  args: { from: v.id("worlds"), to: v.id("worlds") },
  returns: v.number(),
  handler: async (ctx, { from, to }) => {
    const child = await openWorld(ctx, from);
    const rows = await heldIn(ctx, from);
    const pending = new Set(rows.filter((row) => row.inherited).map((row) => row.ticket));
    for (const job of await heldIn(ctx, to)) {
      if (job.due && job._creationTime < child._creationTime && !pending.has(job.ticket)) {
        await ctx.db.delete("held", job._id);
      }
    }
    const own = rows.filter((row) => !row.inherited);
    for (const row of own) {
      if (row.run === null) await cancelIn(ctx, to, row.ticket!, row.at);
      else await ctx.db.patch("held", row._id, { world: to });
    }
    return own.length;
  },
});
