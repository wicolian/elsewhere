// The life of the eight copies. Each is a world of our own component `convex-elsewhere`: the whole database, live, for the
// price of two small writes. Eight agents plan in eight of them at the same time. One is merged in one transaction, the
// others are thrown away, and until then no row and no message leaves any of them.
import { TEMPERS } from "day-rules";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { sameTime } from "../clashes";
import { agentsOf } from "../desk";
import { worlds } from "../elsewhere";
import { ASK_LIFE_MS } from "../limits";

/** A copy of the day for one agent to work in. */
export const openCopy = (ctx: MutationCtx, day: Id<"days">, index: number, life = ASK_LIFE_MS) =>
  worlds.open(ctx, { name: TEMPERS[index]!.name, meta: { day }, ttl: 2 * life });

/** What somebody changed in the real day and this copy changed too, before anybody decides. */
export const clashesOf = async (ctx: QueryCtx, world: string) =>
  (await worlds.preview(ctx, world)).clashes.filter((clash) => !sameTime(clash));

/**
 * Make one copy real. When somebody changed the same thing in the real day meanwhile, nothing happens and we hear about each
 * clash, so a person can say which of the two counts.
 */
export const keepCopy = (ctx: MutationCtx, world: string, settle: Record<string, "reality" | "world">) =>
  worlds.merge(ctx, world, {
    settle: (clash) => settle[clash.key] ?? (sameTime(clash) ? "world" : undefined),
  });

/** Throw every plan of this ask away, except one that has just been merged. */
export async function closeAsk(ctx: MutationCtx, ask: Doc<"asks">, kept: string | null) {
  for (const { world } of await agentsOf(ctx, ask._id)) if (world !== kept) await worlds.discard(ctx, world);
  await ctx.db.patch("asks", ask._id, { state: kept ? "kept" : "stopped", kept });
}
export const stopAsk = (ctx: MutationCtx, ask: Doc<"asks">) => closeAsk(ctx, ask, null);
