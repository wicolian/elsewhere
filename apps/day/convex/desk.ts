// What asks, agents and the sweeper share: finding the open ask of a day, and closing it with all its plans.
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { worlds } from "./elsewhere";

export const agentsOf = (ctx: Pick<QueryCtx, "db">, ask: Id<"asks">) =>
  ctx.db.query("agents").withIndex("by_ask", (q) => q.eq("ask", ask)).collect();

export const isOpen = (ask: Doc<"asks"> | null) => ask?.state === "working" || ask?.state === "ready";

/** The plans a day is waiting for or choosing from right now. */
export async function openAsk(ctx: Pick<QueryCtx, "db">, day: Id<"days">): Promise<Doc<"asks"> | null> {
  const last = await ctx.db.query("asks").withIndex("by_day", (q) => q.eq("day", day)).order("desc").first();
  return isOpen(last) ? last : null;
}

/** The real day has just changed. The plans that are open have to know. */
export async function tellPlans(ctx: Pick<MutationCtx, "db" | "scheduler">, day: Id<"days">) {
  const ask = await openAsk(ctx, day);
  if (ask) for (const { _id } of await agentsOf(ctx, ask._id)) await ctx.scheduler.runAfter(0, internal.crew.catchUp, { agent: _id });
}

/** Throw every plan of this ask away, except one that has just been merged. */
export async function closeAsk(ctx: MutationCtx, ask: Doc<"asks">, kept: string | null) {
  for (const { world } of await agentsOf(ctx, ask._id)) if (world !== kept) await worlds.discard(ctx, world);
  await ctx.db.patch("asks", ask._id, { state: kept ? "kept" : "stopped", kept });
}
export const stopAsk = (ctx: MutationCtx, ask: Doc<"asks">) => closeAsk(ctx, ask, null);
