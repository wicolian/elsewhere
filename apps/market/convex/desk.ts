// What asks and agents share: closing an ask, and the seven other worlds with it.
import type { Doc } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { worlds } from "./elsewhere";

export const agentsOf = (ctx: Pick<QueryCtx, "db">, ask: Doc<"asks">) =>
  ctx.db.query("agents").withIndex("by_ask", (q) => q.eq("ask", ask._id)).collect();

/** The ask a city is working on or choosing from right now. Older ones are kept or stopped. */
export async function openAsk(ctx: Pick<QueryCtx, "db">, city: Doc<"cities">["_id"]): Promise<Doc<"asks"> | null> {
  const last = await ctx.db.query("asks").withIndex("by_city", (q) => q.eq("city", city)).order("desc").first();
  return last && (last.state === "thinking" || last.state === "ready") ? last : null;
}

/** Throw away every plan of this ask, except one that is about to be merged. */
export async function discardPlans(ctx: MutationCtx, ask: Doc<"asks">, except?: string) {
  for (const { world } of await agentsOf(ctx, ask)) if (world !== except) await worlds.discard(ctx, world);
}
export async function stopAsk(ctx: MutationCtx, ask: Doc<"asks">) {
  await discardPlans(ctx, ask);
  await ctx.db.patch("asks", ask._id, { state: "stopped" });
}

/** The ask is ready to choose from once no agent is still at work. */
export async function readyIfDone(ctx: MutationCtx, ask: Doc<"asks">) {
  const busy = (await agentsOf(ctx, ask)).some(({ state }) => state !== "done" && state !== "failed");
  if (!busy && ask.state === "thinking") await ctx.db.patch("asks", ask._id, { state: "ready" });
}
