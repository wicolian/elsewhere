import { v } from "convex/values";
import { ConvexError } from "convex/values";
import type { ElsewhereCode, MutationCtx, QueryCtx } from "convex-elsewhere";
import { api } from "./_generated/api";
import type { DataModel, Id } from "./_generated/dataModel";
import { action, mutation, query, worlds } from "./elsewhere";

const HOUR = 60 * 60 * 1000;

export const calls = mutation({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    // #region open
    const world = await worlds.open(ctx, {
      name: "Give Ana a break",
      kind: "decision",
      meta: { askedBy: "Priya" },
      ttl: 2 * HOUR,
    });
    // #endregion

    // #region check-reads
    const careful = await worlds.open(ctx, { name: "One admin less", checkReads: true });
    // #endregion

    // #region dream
    const dream = await worlds.open(ctx, { name: "By nine tonight", kind: "dream", from: world });
    // #endregion

    // #region get
    const one = await worlds.get(ctx, id);
    if (one?.state !== "open") return;
    // #endregion

    // #region list
    const open = await worlds.list(ctx, { parent: null, state: "open", limit: 20 });
    // #endregion

    // #region diff
    const { changes, effects, counts } = await worlds.diff(ctx, id);
    for (const change of changes) {
      // `change.table` tells TypeScript which fields `doc` and `fields` have.
      if (change.table === "couriers") console.log(change.doc.name, change.fields.load);
    }
    // #endregion

    // #region preview
    const { clashes } = await worlds.preview(ctx, id);
    // #endregion

    // #region refresh
    const after = await worlds.refresh(ctx, id);
    if (after.clashes.length > 0) console.log("Both sides changed something.");
    // #endregion

    // #region merge
    const merged = await worlds.merge(ctx, id, {
      settle: { [`couriers/${clashes[0]?.id}/load`]: "world" },
      seen: clashes,
    });
    if (merged.ok) console.log(`${merged.changed} rows changed, ${merged.sent} messages sent.`);
    else console.log(merged.clashes);
    // #endregion

    // #region discard
    await worlds.discard(ctx, id);
    // #endregion

    // #region clock
    await worlds.setClock(ctx, id, Date.UTC(2026, 11, 25, 21));
    // #endregion

    // #region advance
    let done = false;
    while (!done) ({ done } = await worlds.advance(ctx, dream, { to: one.clock + 3 * HOUR }));
    // #endregion
    return { open, careful, effects, counts };
  },
});

// #region in-action
/** Seven of the helpers work in an action too. */
export const isStillOpen = action({
  args: { id: v.string() },
  handler: async (ctx, { id }): Promise<boolean> => (await worlds.get(ctx, id))?.state === "open",
});
// #endregion

// #region own-world
/** It has a `world` argument of its own, so it runs in reality and gets the id as a value. */
export const review = query({
  args: { world: v.string() },
  handler: (ctx, { world }) => worlds.diff(ctx, world),
});
// #endregion

// #region helper
/** A helper that takes `ctx` gets its type from the package. */
async function rest(ctx: MutationCtx<DataModel>, zone: string) {
  for (const { _id } of await ctx.runQuery(api.shop.couriers, { zone })) await ctx.db.patch(_id, { load: 0 });
}
// #endregion
export const restAll = mutation({
  args: { zone: v.string() },
  handler: (ctx, { zone }) => rest(ctx, zone),
});

// #region real
/** Even in a world, only somebody who is a courier right now gets an answer. */
async function mustWorkHere(ctx: QueryCtx<DataModel>, courier: Id<"couriers">) {
  if (!(await ctx.real.get(courier))) throw new ConvexError("You do not work here any more.");
}
// #endregion
export const myLoad = query({
  args: { courier: v.id("couriers") },
  handler: async (ctx, { courier }) => {
    await mustWorkHere(ctx, courier);
    return (await ctx.db.get(courier))?.load;
  },
});

// #region error
/** In the browser too: an error from Elsewhere is a ConvexError with a code. */
function codeOf(error: unknown): ElsewhereCode | null {
  return error instanceof ConvexError ? error.data.code : null;
}
// #endregion
export const isClosed = (error: unknown) => codeOf(error) === "WORLD_CLOSED";
