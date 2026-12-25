import type { FunctionHandle } from "convex/server";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api.js";
import type { Doc, Id } from "./_generated/dataModel.js";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server.js";
import type { ElsewhereError } from "../errors.js";
import { callIn, unaware } from "../signed.js";
import { held as fields } from "./schema.js";
import { moveFiles } from "./files.js";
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

/**
 * Everything a world knows about jobs and deleted files, or about one of them: its own, and what the worlds it was opened
 * from knew when it left them.
 */
export const known = query({
  args: { world: v.id("worlds"), ticket: v.optional(v.string()) },
  returns: v.array(held),
  handler: async (ctx, { world, ticket }) => {
    const found = new Map<string, Doc<"held">>();
    let until = Infinity;
    for (let at: Id<"worlds"> | null = world; at;) {
      const rows =
        ticket === undefined
          ? await ctx.db
              .query("held")
              .withIndex("by_world", (q) => q.eq("world", at!))
              .collect()
          : [await withTicket(ctx, at, ticket)];
      for (const row of rows)
        if (row?.ticket && row._creationTime <= until && !found.has(row.ticket)) found.set(row.ticket, row);
      const world: Doc<"worlds"> = (await ctx.db.get("worlds", at))!;
      // Two rows of one millisecond still have an order, so its own time is better than ours as long as it is right.
      until = Math.min(until, world.asOf === world.openedAt ? world._creationTime : world.asOf);
      at = world.parent;
    }
    return [...found.values()].map(shown);
  },
});

/** What a world can end that was there before it opened. It waits for the merge, and this is what a person reads. */
const ends = { cancel: "Cancel a scheduled job", file: "Delete a file" };

/** Cancel a job or delete a file. A job that was scheduled in this world is cancelled at once. */
export const end = mutation({
  args: { world: v.id("worlds"), ticket: v.string(), kind: v.union(v.literal("cancel"), v.literal("file")) },
  returns: v.null(),
  handler: async (ctx, { world, ticket, kind }) => {
    const { clock } = await openWorld(ctx, world);
    await endIn(ctx, world, ticket, kind, clock);
    return null;
  },
});

async function endIn(
  ctx: MutationCtx,
  world: Id<"worlds">,
  ticket: string,
  kind: keyof typeof ends,
  at: number,
) {
  const job = await withTicket(ctx, world, ticket);
  if (job?.run === null) return; // already a note to end it
  if (job) await ctx.db.patch("held", job._id, { state: "done", ended: { kind: "canceled" } });
  else {
    await ctx.db.insert("held", {
      world,
      ticket,
      at,
      kind,
      label: ends[kind],
      payload: kind === "file" ? { file: ticket } : null,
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
    await ctx.db.patch("held", job._id, { state: "done", ended: { kind: "success" } });
    return shown(job);
  },
});

/**
 * Run the job that `next` just handed out, in its world. As in reality, one that fails has failed: its own writes are
 * undone and time goes on. One that cannot run in a world waits for the merge after all. Did it run?
 */
export const run = mutation({
  args: { id: v.id("held") },
  returns: v.boolean(),
  handler: async (ctx, { id }) => {
    const job = (await ctx.db.get("held", id))!;
    try {
      await ctx.runMutation(internal.held.attempt, { id });
    } catch (error) {
      if (cannotRunHere(error)) {
        await ctx.db.patch("held", id, { state: "held", ended: undefined });
        return false;
      }
      await ctx.db.patch("held", id, { ended: { kind: "failed", error: String(error) } });
      console.error(`${job.label} failed in the world ${job.world}:`, error);
    }
    return true;
  },
});

/** A transaction of its own, so that a function that turns out to work on the real rows is undone. */
export const attempt = internalMutation({
  args: { id: v.id("held") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const { world, run, payload, label } = (await ctx.db.get("held", id))!;
    const call = (args: object) => ctx.runMutation(run as FunctionHandle<"mutation">, args);
    await callIn({ calledFrom: world }, payload, call, () => unaware(label));
    return null;
  },
});

/** An action, which reaches outside, or a function that needs the real rows or files. */
const cannotRunHere = (error: unknown) =>
  error instanceof ConvexError
    ? (error as ElsewhereError).data?.code === "NOT_IN_A_WORLD"
    : error instanceof Error && /but it is defined as Action|is not a mutation/.test(error.message);

/** What a job in a world is scheduled as in an action, to get a real ticket for it. */
export const nothing = mutation({ args: {}, returns: v.null(), handler: async () => null });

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
    await moveFiles(ctx, from, to);
    let moved = 0;
    for (const row of await ctx.db
      .query("held")
      .withIndex("by_world", (q) => q.eq("world", from))
      .collect()) {
      if (row.inherited) {
        const theirs = row.state === "done" && (await withTicket(ctx, to, row.ticket));
        if (theirs) await ctx.db.patch("held", theirs._id, { state: "done", ended: row.ended });
      } else if (row.state !== "done") {
        if (row.run === null)
          await endIn(ctx, to, row.ticket!, row.kind === "file" ? "file" : "cancel", row.at);
        else await ctx.db.patch("held", row._id, { world: to });
        moved++;
      }
    }
    return moved;
  },
});
