// The one row that says a calendar is followed. Whoever connects, disconnects or writes needs it, and `sync.ts` does the looking.
// elsewhere-ignore-file: what somebody has connected is no part of a day
import { env } from "../_generated/server";
import type { MutationCtx, QueryCtx } from "../_generated/server";

/** Whether calendars are followed on this site at all. */
export const isFollowing = () => /^(?:on|true|yes|1)$/i.test(env.CALENDAR_SYNC?.trim() ?? "");

export const syncOf = (ctx: Pick<QueryCtx, "db">, account: string) =>
  ctx.db
    .query("syncs")
    .withIndex("by_account", (q) => q.eq("account", account))
    .unique();

/** Just connected, on a page that said so. Nothing is read before their browser has told us the time zone. */
export async function startFollowing(ctx: Pick<MutationCtx, "db">, account: string) {
  const sync = await syncOf(ctx, account),
    fresh = {
      on: true,
      seenAt: Date.now(),
      nextAt: null,
      syncedAt: null,
      run: null,
      since: null,
      readAt: 0,
      from: 0,
    };
  if (sync) await ctx.db.patch("syncs", sync._id, fresh);
  else await ctx.db.insert("syncs", { account, ...fresh, zone: null, noRoom: null, days: [] });
}
/** Whoever is looking right now comes back with nothing. The days stay, as days of their own. */
export async function stopFollowing(ctx: Pick<MutationCtx, "db">, account: string) {
  const sync = await syncOf(ctx, account);
  if (sync) await ctx.db.delete("syncs", sync._id);
}
/** What is being read right now is out of date. */
export async function interrupt(ctx: Pick<MutationCtx, "db">, account: string) {
  const sync = await syncOf(ctx, account);
  if (sync?.run) await ctx.db.patch("syncs", sync._id, { run: null });
}
