import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel.js";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server.js";
import { held as fields } from "./schema.js";
import { openWorld } from "./scope.js";

const held = v.object({ id: v.id("held"), ...fields, madeAt: v.number() });
const shown = ({ _id: id, _creationTime: madeAt, world, ...row }: Doc<"held">) => ({ id, ...row, madeAt });

const inState = (ctx: QueryCtx, world: Id<"worlds">, state: Doc<"held">["state"]) =>
  ctx.db.query("held").withIndex("by_state", (q) => q.eq("world", world).eq("state", state));

const withTicket = (ctx: QueryCtx, world: Id<"worlds">, ticket: string | null) =>
  ctx.db
    .query("held")
    .withIndex("by_ticket", (q) => q.eq("world", world).eq("ticket", ticket))
    .unique();

export const hold = mutation({
  args: { world: v.id("worlds"), ...fields },
  returns: v.null(),
  handler: async (ctx, args) => {
    await openWorld(ctx, args.world);
    await ctx.db.insert("held", args);
    return null;
  },
});

/** What this world itself is holding, oldest first. */
export const list = query({
  args: { world: v.id("worlds") },
  returns: v.array(held),
  handler: async (ctx, { world }) => {
    await openWorld(ctx, world);
    const rows = [
      ...(await inState(ctx, world, "due").collect()),
      ...(await inState(ctx, world, "held").collect()),
    ];
    return rows
      .filter((row) => !row.inherited)
      .sort((a, b) => a._creationTime - b._creationTime)
      .map(shown);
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
  const job = await withTicket(ctx, world, ticket);
  if (job?.run === null) return; // already a note to cancel it
  if (job) await ctx.db.patch("held", job._id, { state: "done" });
  else {
    await ctx.db.insert("held", {
      world,
      ticket,
      at,
      kind: "cancel",
      label: "Cancel a scheduled job",
      payload: null,
      run: null,
      state: "held",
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
      .withIndex("by_state", (q) => q.eq("world", world).eq("state", "due").lte("at", to))
      .first();
    await ctx.db.patch("worlds", world, { clock: Math.max(clock, job ? job.at : to) });
    if (!job) return null;
    await ctx.db.patch("held", job._id, { state: "done" });
    return shown(job);
  },
});

/** The job that `next` just handed out cannot run in a world, so it waits for the merge after all. */
export const putBack = mutation({
  args: { id: v.id("held") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    await ctx.db.patch("held", id, { state: "held" });
    return null;
  },
});

/**
 * Jobs pending in the parent are pending in a world opened from it, so its clock can run them. Again at a refresh: new
 * ones come in, and those the parent is done with go away. What already ran or was cancelled here stays that way.
 */
export async function inheritJobs(ctx: MutationCtx, parent: Id<"worlds">, world: Id<"worlds">) {
  const pending = await inState(ctx, parent, "due").collect();
  const tickets = new Set(pending.map(({ ticket }) => ticket));
  const known = new Set<string | null>();
  for await (const row of ctx.db.query("held").withIndex("by_world", (q) => q.eq("world", world))) {
    if (!row.inherited) continue;
    if (tickets.has(row.ticket)) known.add(row.ticket);
    else await ctx.db.delete("held", row._id);
  }
  for (const { _id, _creationTime, ...job } of pending) {
    if (!known.has(job.ticket)) await ctx.db.insert("held", { ...job, world, inherited: true });
  }
}

/** A world merges into the world it was opened from: what it held is held there now. Returns how many that was. */
export const move = mutation({
  args: { from: v.id("worlds"), to: v.id("worlds") },
  returns: v.number(),
  handler: async (ctx, { from, to }) => {
    await openWorld(ctx, from);
    await openWorld(ctx, to);
    let moved = 0;
    for (const row of await ctx.db
      .query("held")
      .withIndex("by_world", (q) => q.eq("world", from))
      .collect()) {
      if (row.inherited) {
        const theirs = row.state === "done" && (await withTicket(ctx, to, row.ticket));
        if (theirs) await ctx.db.patch("held", theirs._id, { state: "done" });
      } else if (row.state !== "done") {
        if (row.run === null) await cancelIn(ctx, to, row.ticket!, row.at);
        else await ctx.db.patch("held", row._id, { world: to });
        moved++;
      }
    }
    return moved;
  },
});
